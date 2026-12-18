import io
import os
import json
from contextlib import asynccontextmanager
from datetime import date, timedelta
from typing import Any
from urllib.error import URLError
from urllib.request import Request, urlopen

import pandas as pd
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .database import Base, SessionLocal, engine, get_db, utcnow
from .models import Order, OrderItem, Product, Setting, StockMovement
from .schemas import ChatInput, OrderStatusUpdate, ProductInput, ReportRequest, SettingsInput, StockAdjustment
from .seed import reset_demo_data

@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if db.scalar(select(func.count(Product.id))) == 0:
            reset_demo_data(db)
    yield


app = FastAPI(title="GarmentIQ API", version="1.0.0", description="Local demo analytics API for fictional garments business data.", lifespan=lifespan)
allowed_origins = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)

LOW_STOCK_THRESHOLD = int(os.getenv("LOW_STOCK_THRESHOLD", "8"))
SLOW_MOVING_DAYS = int(os.getenv("SLOW_MOVING_DAYS", "30"))


def stock_status(product: Product) -> str:
    if product.quantity == 0:
        return "out_of_stock"
    if product.quantity <= max(product.reorder_level, LOW_STOCK_THRESHOLD):
        return "low_stock"
    return "in_stock"


def product_dict(product: Product) -> dict[str, Any]:
    return {
        "id": product.id, "sku": product.sku, "name": product.name, "category": product.category,
        "size": product.size, "colour": product.colour, "price": product.price, "cost": product.cost,
        "quantity": product.quantity, "reorder_level": product.reorder_level,
        "supplier": product.supplier, "stock_status": stock_status(product),
    }


def sales_rows(db: Session, start_date: date | None = None, end_date: date | None = None, category: str | None = None):
    query = (
        select(OrderItem, Order, Product)
        .join(Order, Order.id == OrderItem.order_id)
        .join(Product, Product.id == OrderItem.product_id)
        .where(Order.status == "completed")
    )
    if start_date:
        query = query.where(Order.order_date >= start_date)
    if end_date:
        query = query.where(Order.order_date <= end_date)
    if category and category != "All categories":
        query = query.where(Product.category == category)
    return db.execute(query).all()


def sales_summary(db: Session, start_date: date, end_date: date) -> dict[str, float | int]:
    rows = sales_rows(db, start_date, end_date)
    revenue = sum(item.quantity * item.unit_price for item, _, _ in rows)
    units = sum(item.quantity for item, _, _ in rows)
    orders = len({order.id for _, order, _ in rows})
    return {"revenue": round(revenue, 2), "units_sold": units, "orders": orders}


def dashboard_data(db: Session, start_date: date, end_date: date) -> dict[str, Any]:
    span = max((end_date - start_date).days + 1, 1)
    prev_end = start_date - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span - 1)
    current = sales_summary(db, start_date, end_date)
    previous = sales_summary(db, prev_start, prev_end)
    products = db.scalars(select(Product).where(Product.active.is_(True))).all()
    rows = sales_rows(db, start_date, end_date)
    daily: dict[date, dict[str, float | int]] = {}
    categories: dict[str, dict[str, float | int]] = {}
    best: dict[int, dict[str, Any]] = {}
    for item, order, product in rows:
        day = daily.setdefault(order.order_date, {"revenue": 0.0, "units": 0})
        day["revenue"] += item.quantity * item.unit_price
        day["units"] += item.quantity
        cat = categories.setdefault(product.category, {"revenue": 0.0, "units": 0})
        cat["revenue"] += item.quantity * item.unit_price
        cat["units"] += item.quantity
        entry = best.setdefault(product.id, {"product_id": product.id, "name": product.name, "sku": product.sku, "units": 0, "revenue": 0.0})
        entry["units"] += item.quantity
        entry["revenue"] += item.quantity * item.unit_price
    low = sorted([p for p in products if stock_status(p) != "in_stock"], key=lambda p: p.quantity)
    inventory_health = {"in_stock": 0, "low_stock": 0, "out_of_stock": 0}
    for product in products:
        inventory_health[stock_status(product)] += 1
    order_activity: dict[date, dict[str, int]] = {}
    for order in db.scalars(select(Order).where(Order.order_date >= start_date, Order.order_date <= end_date)).all():
        counts = order_activity.setdefault(order.order_date, {"completed": 0, "processing": 0, "cancelled": 0})
        counts[order.status] += 1
    revenue_change = ((current["revenue"] - previous["revenue"]) / previous["revenue"] * 100) if previous["revenue"] else None
    orders_change = ((current["orders"] - previous["orders"]) / previous["orders"] * 100) if previous["orders"] else None
    return {
        "period": {"start_date": start_date, "end_date": end_date, "previous_start_date": prev_start, "previous_end_date": prev_end},
        "metrics": {
            **current,
            "inventory_value": round(sum(p.cost * p.quantity for p in products), 2),
            "low_stock_count": len(low),
            "revenue_change_pct": round(revenue_change, 1) if revenue_change is not None else None,
            "orders_change_pct": round(orders_change, 1) if orders_change is not None else None,
            "revenue_definition": "Completed orders only; excludes cancelled and processing orders.",
        },
        "daily": [{"date": key.isoformat(), **value} for key, value in sorted(daily.items())],
        "order_activity": [{"date": key.isoformat(), **value} for key, value in sorted(order_activity.items())],
        "inventory_health": inventory_health,
        "categories": [{"category": key, **value} for key, value in sorted(categories.items(), key=lambda row: row[1]["revenue"], reverse=True)],
        "top_products": sorted(best.values(), key=lambda row: row["units"], reverse=True)[:5],
        "recent_orders": [
            {"id": o.id, "order_number": o.order_number, "order_date": o.order_date.isoformat(), "customer": o.customer, "status": o.status, "total": o.total}
            for o in db.scalars(select(Order).order_by(Order.order_date.desc(), Order.id.desc()).limit(6)).all()
        ],
        "inventory_alerts": [product_dict(p) for p in low[:6]],
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "GarmentIQ API"}


@app.get("/api/dashboard")
def dashboard(
    start_date: date | None = None,
    end_date: date | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    end = end_date or date.today()
    start = start_date or end - timedelta(days=29)
    if start > end:
        raise HTTPException(status_code=422, detail="start_date must be on or before end_date")
    return dashboard_data(db, start, end)


@app.get("/api/products")
def list_products(
    search: str = "",
    category: str = "All categories",
    status: str = "all",
    sort_by: str = "name",
    sort_dir: str = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    allowed_sort = {"name": Product.name, "sku": Product.sku, "category": Product.category, "quantity": Product.quantity, "price": Product.price}
    if sort_by not in allowed_sort or sort_dir not in {"asc", "desc"}:
        raise HTTPException(status_code=422, detail="Unsupported sort field or direction")
    query = select(Product).where(Product.active.is_(True))
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.where((Product.name.ilike(term)) | (Product.sku.ilike(term)) | (Product.supplier.ilike(term)))
    if category != "All categories":
        query = query.where(Product.category == category)
    products = db.scalars(query.order_by(allowed_sort[sort_by].desc() if sort_dir == "desc" else allowed_sort[sort_by].asc())).all()
    if status != "all":
        products = [product for product in products if stock_status(product) == status]
    total = len(products)
    return {"items": [product_dict(p) for p in products[(page - 1) * page_size:page * page_size]], "total": total, "page": page, "page_size": page_size}


@app.post("/api/products", status_code=201)
def create_product(payload: ProductInput, db: Session = Depends(get_db)) -> dict[str, Any]:
    product = Product(**payload.model_dump())
    db.add(product)
    try:
        db.flush()
        if product.quantity:
            db.add(StockMovement(product_id=product.id, quantity_delta=product.quantity, reason="Initial stock"))
        db.commit()
        db.refresh(product)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A product with this SKU already exists") from exc
    return product_dict(product)


@app.put("/api/products/{product_id}")
def update_product(product_id: int, payload: ProductInput, db: Session = Depends(get_db)) -> dict[str, Any]:
    product = db.get(Product, product_id)
    if not product or not product.active:
        raise HTTPException(status_code=404, detail="Product not found")
    previous_quantity = product.quantity
    for field, value in payload.model_dump().items():
        if field != "quantity":
            setattr(product, field, value)
    if payload.quantity != previous_quantity:
        db.add(StockMovement(product_id=product.id, quantity_delta=payload.quantity - previous_quantity, reason="Product edit adjustment"))
        product.quantity = payload.quantity
    try:
        db.commit()
        db.refresh(product)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A product with this SKU already exists") from exc
    return product_dict(product)


@app.delete("/api/products/{product_id}", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db)) -> None:
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    product.active = False
    db.commit()


@app.get("/api/stock-movements")
def list_stock_movements(product_id: int | None = None, limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db)):
    query = select(StockMovement).options(joinedload(StockMovement.product)).order_by(StockMovement.created_at.desc()).limit(limit)
    if product_id:
        query = query.where(StockMovement.product_id == product_id)
    return [
        {"id": m.id, "product_id": m.product_id, "sku": m.product.sku, "product_name": m.product.name, "quantity_delta": m.quantity_delta, "reason": m.reason, "reference": m.reference, "created_at": m.created_at.isoformat()}
        for m in db.scalars(query).all()
    ]


@app.post("/api/stock-movements", status_code=201)
def adjust_stock(product_id: int, payload: StockAdjustment, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product or not product.active:
        raise HTTPException(status_code=404, detail="Product not found")
    if product.quantity + payload.quantity_delta < 0:
        raise HTTPException(status_code=422, detail="Stock adjustment cannot make inventory negative")
    product.quantity += payload.quantity_delta
    movement = StockMovement(product_id=product.id, quantity_delta=payload.quantity_delta, reason=payload.reason)
    db.add(movement)
    db.commit()
    db.refresh(movement)
    return {"id": movement.id, "product": product_dict(product), "quantity_delta": movement.quantity_delta, "reason": movement.reason, "created_at": movement.created_at.isoformat()}


@app.get("/api/sales")
def sales_analytics(
    start_date: date | None = None,
    end_date: date | None = None,
    category: str = "All categories",
    granularity: str = "daily",
    db: Session = Depends(get_db),
):
    end = end_date or date.today()
    start = start_date or end - timedelta(days=89)
    if start > end or granularity not in {"daily", "monthly"}:
        raise HTTPException(status_code=422, detail="Invalid date range or granularity")
    rows = sales_rows(db, start, end, category)
    trends: dict[str, dict[str, float | int]] = {}
    categories: dict[str, dict[str, float | int]] = {}
    products: dict[str, dict[str, Any]] = {}
    for item, order, product in rows:
        key = order.order_date.strftime("%Y-%m") if granularity == "monthly" else order.order_date.isoformat()
        trend = trends.setdefault(key, {"revenue": 0.0, "units": 0})
        trend["revenue"] += item.quantity * item.unit_price
        trend["units"] += item.quantity
        cat = categories.setdefault(product.category, {"revenue": 0.0, "units": 0})
        cat["revenue"] += item.quantity * item.unit_price
        cat["units"] += item.quantity
        entry = products.setdefault(product.sku, {"sku": product.sku, "name": product.name, "category": product.category, "units": 0, "revenue": 0.0, "last_sold": None})
        entry["units"] += item.quantity
        entry["revenue"] += item.quantity * item.unit_price
        entry["last_sold"] = max(entry["last_sold"] or "", order.order_date.isoformat())
    product_list = list(products.values())
    moving = sorted(product_list, key=lambda row: row["units"], reverse=True)
    slow = []
    cutoff = end - timedelta(days=SLOW_MOVING_DAYS)
    for product in db.scalars(select(Product).where(Product.active.is_(True))).all():
        sales = products.get(product.sku)
        if not sales or date.fromisoformat(sales["last_sold"]) < cutoff:
            slow.append({"sku": product.sku, "name": product.name, "category": product.category, "units": sales["units"] if sales else 0, "last_sold": sales["last_sold"] if sales else None, "days_without_sale": (end - date.fromisoformat(sales["last_sold"])).days if sales else None})
    target = float(os.getenv("MONTHLY_REVENUE_TARGET", "5000"))
    current_month = sum(value["revenue"] for key, value in trends.items() if key.startswith(end.strftime("%Y-%m")))
    return {
        "period": {"start_date": start.isoformat(), "end_date": end.isoformat(), "granularity": granularity},
        "trends": [{"period": key, **value} for key, value in sorted(trends.items())],
        "categories": [{"category": key, **value} for key, value in sorted(categories.items(), key=lambda item: item[1]["revenue"], reverse=True)],
        "best_moving": moving[:5],
        "slow_moving": slow[:6],
        "target": {"monthly_revenue_target": target, "current_month_revenue": round(current_month, 2), "attainment_pct": round(current_month / target * 100, 1) if target else None, "type": "Configured demo target; not a forecast."},
    }


@app.get("/api/orders")
def list_orders(
    search: str = "",
    status: str = "all",
    start_date: date | None = None,
    end_date: date | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = select(Order).options(joinedload(Order.items).joinedload(OrderItem.product))
    if status != "all":
        if status not in {"completed", "processing", "cancelled"}:
            raise HTTPException(status_code=422, detail="Unsupported order status")
        query = query.where(Order.status == status)
    if start_date:
        query = query.where(Order.order_date >= start_date)
    if end_date:
        query = query.where(Order.order_date <= end_date)
    if search:
        query = query.where((Order.order_number.ilike(f"%{search}%")) | (Order.customer.ilike(f"%{search}%")))
    orders = db.scalars(query.order_by(Order.order_date.desc(), Order.id.desc())).unique().all()
    total = len(orders)
    selected = orders[(page - 1) * page_size:page * page_size]
    return {"items": [{"id": o.id, "order_number": o.order_number, "order_date": o.order_date.isoformat(), "customer": o.customer, "status": o.status, "total": o.total, "items": [{"product_id": i.product_id, "sku": i.product.sku, "name": i.product.name, "quantity": i.quantity, "unit_price": i.unit_price} for i in o.items]} for o in selected], "total": total, "page": page, "page_size": page_size}


@app.put("/api/orders/{order_id}/status")
def update_order_status(order_id: int, payload: OrderStatusUpdate, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    old_status = order.status
    if old_status == payload.status:
        return {"id": order.id, "order_number": order.order_number, "status": order.status}
    if old_status != "completed" and payload.status == "completed":
        for item in order.items:
            product = db.get(Product, item.product_id)
            if product.quantity < item.quantity:
                raise HTTPException(status_code=409, detail=f"Insufficient stock for {product.sku}")
            product.quantity -= item.quantity
            db.add(StockMovement(product_id=product.id, quantity_delta=-item.quantity, reason="Order completed", reference=order.order_number))
    elif old_status == "completed" and payload.status != "completed":
        for item in order.items:
            product = db.get(Product, item.product_id)
            product.quantity += item.quantity
            db.add(StockMovement(product_id=product.id, quantity_delta=item.quantity, reason="Order status reversed", reference=order.order_number))
    order.status = payload.status
    db.commit()
    return {"id": order.id, "order_number": order.order_number, "status": order.status}


@app.get("/api/insights")
def get_insights(db: Session = Depends(get_db)):
    today = date.today()
    current_start = today - timedelta(days=29)
    previous_start = today - timedelta(days=59)
    current = sales_summary(db, current_start, today)
    previous = sales_summary(db, previous_start, current_start - timedelta(days=1))
    products = db.scalars(select(Product).where(Product.active.is_(True))).all()
    facts: list[dict[str, Any]] = []
    for product in products:
        if stock_status(product) != "in_stock":
            facts.append({
                "type": "low_stock" if product.quantity else "out_of_stock",
                "title": f"Replenish {product.name}",
                "metric": f"{product.quantity} units on hand",
                "period": "Current inventory",
                "reason": f"On-hand quantity is at or below reorder level ({product.reorder_level}).",
                "recommendation": f"Review a purchase of at least {max(product.reorder_level * 2 - product.quantity, product.reorder_level)} units from {product.supplier}.",
                "kind": "calculated fact and recommendation",
            })
    change = ((current["revenue"] - previous["revenue"]) / previous["revenue"] * 100) if previous["revenue"] else None
    if change is not None:
        facts.append({
            "type": "sales_change", "title": "Revenue compared with previous 30 days",
            "metric": f"{change:+.1f}%", "period": f"{current_start.isoformat()} to {today.isoformat()} vs previous 30 days",
            "reason": f"Completed-order revenue changed from {format_currency_amount(previous['revenue'], configured_currency(db))} to {format_currency_amount(current['revenue'], configured_currency(db))}.",
            "recommendation": "Review category and product trends before changing purchasing plans.",
            "kind": "calculated fact and recommendation",
        })
    sales_by_product: dict[int, int] = {}
    for item, _, product in sales_rows(db, today - timedelta(days=SLOW_MOVING_DAYS), today):
        sales_by_product[product.id] = sales_by_product.get(product.id, 0) + item.quantity
    slow = sorted((p for p in products if sales_by_product.get(p.id, 0) == 0 and p.quantity > 0), key=lambda p: p.quantity, reverse=True)[:4]
    for product in slow:
        facts.append({
            "type": "slow_moving", "title": f"Review {product.name}",
            "metric": "0 units sold", "period": f"Last {SLOW_MOVING_DAYS} days",
            "reason": "No completed-order units were recorded during the configured review period.",
            "recommendation": "Consider a promotion or reducing the next replenishment quantity.",
            "kind": "calculated fact and recommendation",
        })
    return {"generated_at": utcnow().isoformat(), "period_days": 30, "items": facts[:16]}


def report_frame(report_type: str, db: Session, request: ReportRequest) -> pd.DataFrame:
    currency = configured_currency(db)
    if request.start_date and request.end_date and request.start_date > request.end_date:
        raise HTTPException(status_code=422, detail="start_date must be on or before end_date")
    if report_type == "inventory":
        products = db.scalars(select(Product).where(Product.active.is_(True)).order_by(Product.category, Product.name)).all()
        rows = [product_dict(p) | {"stock_value": round(p.cost * p.quantity, 2), "currency": currency} for p in products]
        frame = pd.DataFrame(rows)
        if request.category:
            frame = frame[frame["category"] == request.category]
        return frame
    if report_type == "sales":
        rows = sales_rows(db, request.start_date, request.end_date, request.category)
        return pd.DataFrame([
            {"order_number": order.order_number, "order_date": order.order_date.isoformat(), "customer": order.customer, "sku": product.sku, "product": product.name, "category": product.category, "units": item.quantity, "unit_price": item.unit_price, "revenue": round(item.quantity * item.unit_price, 2), "currency": currency}
            for item, order, product in rows
        ], columns=["order_number", "order_date", "customer", "sku", "product", "category", "units", "unit_price", "revenue", "currency"])
    if report_type == "low-stock":
        products = db.scalars(select(Product).where(Product.active.is_(True))).all()
        rows = [product_dict(p) | {"currency": currency} for p in products if stock_status(p) != "in_stock"]
        return pd.DataFrame(rows)
    if report_type == "performance":
        data: dict[int, dict[str, Any]] = {}
        for item, order, product in sales_rows(db, request.start_date, request.end_date, request.category):
            entry = data.setdefault(product.id, {"sku": product.sku, "product": product.name, "category": product.category, "units": 0, "revenue": 0.0, "estimated_gross_profit": 0.0, "currency": currency})
            entry["units"] += item.quantity
            entry["revenue"] += item.quantity * item.unit_price
            entry["estimated_gross_profit"] += item.quantity * (item.unit_price - product.cost)
        return pd.DataFrame(sorted(data.values(), key=lambda row: row["revenue"], reverse=True))
    raise HTTPException(status_code=422, detail="Unsupported report type")


@app.post("/api/reports/{report_type}")
def download_report(report_type: str, request: ReportRequest, format: str = Query("xlsx", pattern="^(xlsx|csv)$"), db: Session = Depends(get_db)):
    frame = report_frame(report_type, db, request)
    filename = f"garmentiq-{report_type}-{date.today().isoformat()}.{format}"
    buffer = io.BytesIO()
    if format == "csv":
        frame.to_csv(buffer, index=False)
        media_type = "text/csv"
    else:
        with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
            frame.to_excel(writer, sheet_name=report_type[:31].title(), index=False)
            worksheet = writer.sheets[report_type[:31].title()]
            worksheet.freeze_panes = "A2"
            worksheet.auto_filter.ref = worksheet.dimensions
            currency = configured_currency(db)
            symbols = {"INR": "₹", "KWD": "KWD ", "USD": "$", "AED": "AED ", "EUR": "€", "GBP": "£", "SAR": "ر.س "}
            decimals = 3 if currency == "KWD" else 2
            money_format = f'"{symbols[currency]}"#,##0.' + ("0" * decimals)
            money_columns = {"price", "cost", "unit_price", "revenue", "stock_value", "estimated_gross_profit"}
            for column_cells in worksheet.columns:
                width = min(max(max(len(str(cell.value or "")) for cell in column_cells) + 2, 12), 42)
                worksheet.column_dimensions[column_cells[0].column_letter].width = width
                if str(column_cells[0].value) in money_columns:
                    for cell in column_cells[1:]:
                        cell.number_format = money_format
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    buffer.seek(0)
    return StreamingResponse(buffer, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


def configured_currency(db: Session) -> str:
    return db.get(Setting, "currency").value if db.get(Setting, "currency") else os.getenv("CURRENCY", "KWD")


def format_currency_amount(amount: float, currency: str) -> str:
    decimals = 3 if currency == "KWD" else 2
    formatted = f"{amount:,.{decimals}f}"
    if currency == "INR":
        whole, fraction = formatted.split(".")
        digits = whole.replace(",", "")
        if len(digits) > 3:
            grouped = digits[-3:]
            digits = digits[:-3]
            groups = []
            while digits:
                groups.append(digits[-2:])
                digits = digits[:-2]
            whole = ",".join(reversed(groups)) + "," + grouped
        else:
            whole = digits
        return f"₹{whole}.{fraction}"
    symbol = {"KWD": "KWD ", "USD": "$", "AED": "AED ", "EUR": "€", "GBP": "£", "SAR": "ر.س "}
    return f"{symbol.get(currency, currency + ' ')}{formatted}"


def fallback_answer(question: str, db: Session) -> dict[str, Any]:
    lowered = question.lower()
    today = date.today()
    currency = configured_currency(db)
    if any(term in lowered for term in ("restock", "reorder", "low stock", "out of stock")):
        products = db.scalars(select(Product).where(Product.active.is_(True))).all()
        items = [p for p in products if stock_status(p) != "in_stock"]
        answer = f"{len(items)} products are at or below their reorder point. " + "; ".join(f"{p.name} ({p.quantity} on hand, reorder at {p.reorder_level})" for p in items[:8])
        sources = [{"sku": p.sku, "quantity": p.quantity, "reorder_level": p.reorder_level} for p in items[:8]]
        period = "Current inventory"
    elif any(term in lowered for term in ("slow", "not moving", "slow-moving")):
        cutoff = today - timedelta(days=SLOW_MOVING_DAYS)
        rows = sales_rows(db, cutoff, today)
        sold: dict[int, int] = {}
        last: dict[int, date] = {}
        for item, order, product in rows:
            sold[product.id] = sold.get(product.id, 0) + item.quantity
            last[product.id] = max(last.get(product.id, date.min), order.order_date)
        items = [p for p in db.scalars(select(Product).where(Product.active.is_(True))).all() if p.id not in sold]
        answer = f"{len(items)} products had no completed sales in the last {SLOW_MOVING_DAYS} days. " + (", ".join(p.name for p in items[:8]) or "No items meet that rule.")
        sources = [{"sku": p.sku, "on_hand": p.quantity, "units_sold": 0} for p in items[:8]]
        period = f"Last {SLOW_MOVING_DAYS} days ending {today.isoformat()}"
    elif any(term in lowered for term in ("inventory value", "stock value", "highest value")):
        products = db.scalars(select(Product).where(Product.active.is_(True))).all()
        ranked = sorted(products, key=lambda product: product.cost * product.quantity, reverse=True)[:8]
        answer = "Products with the highest current inventory value at unit cost: " + ("; ".join(f"{p.name}: {format_currency_amount(p.cost * p.quantity, currency)}" for p in ranked) if ranked else "no active products found.")
        sources = [{"sku": p.sku, "on_hand": p.quantity, "unit_cost": p.cost, "inventory_value": round(p.cost * p.quantity, 2), "currency": currency} for p in ranked]
        period = "Current inventory"
    elif any(term in lowered for term in ("top-selling product", "top selling product", "best-selling product", "best selling product")):
        start = today.replace(day=1)
        product_map: dict[int, dict[str, Any]] = {}
        for item, _, product in sales_rows(db, start, today):
            entry = product_map.setdefault(product.id, {"sku": product.sku, "name": product.name, "units": 0, "revenue": 0.0})
            entry["units"] += item.quantity
            entry["revenue"] += item.quantity * item.unit_price
        best = sorted(product_map.values(), key=lambda row: row["units"], reverse=True)[:8]
        answer = "This month's top-selling products by completed units: " + ("; ".join(f"{row['name']}: {row['units']} units, {format_currency_amount(row['revenue'], currency)} revenue" for row in best) if best else "no completed sales recorded yet.")
        sources = best
        period = f"{start.isoformat()} to {today.isoformat()}"
    elif any(term in lowered for term in ("category", "top-selling", "top selling")):
        start = today.replace(day=1)
        rows = sales_rows(db, start, today)
        categories: dict[str, dict[str, float | int]] = {}
        for item, _, product in rows:
            row = categories.setdefault(product.category, {"units": 0, "revenue": 0.0})
            row["units"] += item.quantity
            row["revenue"] += item.quantity * item.unit_price
        best = sorted(categories.items(), key=lambda item: item[1]["revenue"], reverse=True)
        answer = "This month's completed-order category leaders by revenue: " + ("; ".join(f"{name}: {facts['units']} units, {format_currency_amount(facts['revenue'], currency)}" for name, facts in best[:5]) if best else "no completed sales recorded yet.")
        sources = [{"category": name, **facts} for name, facts in best[:5]]
        period = f"{start.isoformat()} to {today.isoformat()}"
    elif any(term in lowered for term in ("month", "performance", "summar")):
        start = today.replace(day=1)
        current = sales_summary(db, start, today)
        previous_end = start - timedelta(days=1)
        previous = sales_summary(db, previous_end.replace(day=1), previous_end)
        change = ((current["revenue"] - previous["revenue"]) / previous["revenue"] * 100) if previous["revenue"] else None
        change_text = f" Revenue is {change:+.1f}% versus last month." if change is not None else " There is no prior-month revenue baseline for comparison."
        answer = f"Month-to-date: {format_currency_amount(current['revenue'], currency)} revenue from {current['orders']} completed orders and {current['units_sold']} units.{change_text} Revenue excludes cancelled and processing orders."
        sources = [current | {"previous_month_revenue": previous["revenue"]}]
        period = f"{start.isoformat()} to {today.isoformat()} vs previous calendar month"
    else:
        answer = "I can answer questions about current restocking needs, slow-moving products, this month's top-selling categories, and month-to-date performance. Try one of the suggested prompts."
        sources = []
        period = "No data query run"
    return {"answer": answer, "mode": "demo", "period": period, "sources": sources}


@app.post("/api/assistant/chat")
def assistant_chat(payload: ChatInput, db: Session = Depends(get_db)):
    result = fallback_answer(payload.question, db)
    api_key = os.getenv("LLM_API_KEY", "").strip()
    base_url = os.getenv("LLM_BASE_URL", "").strip()
    model = os.getenv("LLM_MODEL", "").strip()
    if not (api_key and base_url and model):
        return result
    prompt = (
        "Answer using only the supplied JSON data. Do not invent figures or claim actions. "
        "Say when the data is insufficient. Keep the date period and supporting figures explicit.\n"
        f"Question: {payload.question}\nData: {result}"
    )
    body = json.dumps({"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.2}).encode()
    request = Request(f"{base_url.rstrip('/')}/chat/completions", data=body, headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}, method="POST")
    try:
        with urlopen(request, timeout=20) as response:
            content = json.loads(response.read())
        answer = content["choices"][0]["message"]["content"]
        return result | {"answer": answer, "mode": "configured provider"}
    except (URLError, KeyError, ValueError, TimeoutError) as exc:
        raise HTTPException(status_code=502, detail="The configured assistant provider could not complete the request. Demo query results are available after retrying without the provider.") from exc


@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db)):
    settings = {setting.key: setting.value for setting in db.scalars(select(Setting)).all()}
    return settings | {"currency": settings.get("currency", "KWD"), "theme": settings.get("theme", "light"), "reporting_frequency": "Manual / on-demand"}


@app.put("/api/settings")
def update_settings(payload: SettingsInput, db: Session = Depends(get_db)):
    settings_payload = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not settings_payload:
        raise HTTPException(status_code=422, detail="Provide at least one setting to update")
    for key, value in settings_payload.items():
        setting = db.get(Setting, key)
        if setting:
            setting.value = value.strip()
        else:
            db.add(Setting(key=key, value=value.strip()))
    db.commit()
    return get_settings(db)


@app.post("/api/settings/reset")
def reset_demo(db: Session = Depends(get_db)):
    reset_demo_data(db)
    return {"message": "Fictional demo data was reset.", "reset_at": utcnow().isoformat()}
