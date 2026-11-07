import random
import os
from datetime import date, datetime, timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from .database import utcnow
from .models import Order, OrderItem, Product, Setting, StockMovement


PRODUCT_SEEDS = [
    ("SH-001", "Oxford cotton shirt", "Shirts", "M", "White", 18.5, 9.2, 5, 12, "Al Noor Textiles"),
    ("SH-002", "Linen blend shirt", "Shirts", "L", "Sand", 24.0, 12.8, 24, 10, "Al Noor Textiles"),
    ("SH-003", "Classic poplin shirt", "Shirts", "S", "Sky blue", 16.0, 7.5, 43, 12, "Gulf Stitch Co."),
    ("TR-001", "Tapered office trouser", "Trousers", "M", "Charcoal", 28.0, 14.0, 7, 10, "Desert Loom"),
    ("TR-002", "Stretch chino trouser", "Trousers", "L", "Navy", 26.0, 13.5, 31, 10, "Desert Loom"),
    ("TR-003", "Pleated formal trouser", "Trousers", "XL", "Black", 32.0, 17.0, 14, 8, "Gulf Stitch Co."),
    ("JN-001", "Straight-fit denim", "Jeans", "32", "Indigo", 31.0, 16.5, 4, 9, "Blue Thread Mills"),
    ("JN-002", "Relaxed denim jean", "Jeans", "34", "Washed blue", 34.0, 18.0, 28, 9, "Blue Thread Mills"),
    ("JN-003", "Slim stretch jean", "Jeans", "30", "Black", 29.0, 15.0, 16, 8, "Blue Thread Mills"),
    ("DR-001", "Everyday midi dress", "Dresses", "M", "Olive", 38.0, 19.0, 19, 8, "Palm & Thread"),
    ("DR-002", "Printed wrap dress", "Dresses", "S", "Terracotta", 44.0, 22.0, 6, 8, "Palm & Thread"),
    ("DR-003", "Linen shirt dress", "Dresses", "L", "Ivory", 49.0, 25.0, 12, 7, "Maison Textile"),
    ("UN-001", "Executive uniform shirt", "Uniforms", "L", "White", 15.0, 7.0, 62, 18, "Gulf Stitch Co."),
    ("UN-002", "Service uniform set", "Uniforms", "M", "Navy", 29.0, 15.0, 21, 12, "Desert Loom"),
    ("UN-003", "Chef jacket", "Uniforms", "XL", "White", 22.0, 10.5, 3, 8, "Al Noor Textiles"),
    ("TS-001", "Essential crew T-shirt", "T-shirts", "M", "Black", 12.0, 5.2, 48, 15, "Cotton House"),
    ("TS-002", "Heavyweight pocket tee", "T-shirts", "L", "Forest", 16.5, 7.8, 17, 12, "Cotton House"),
    ("TS-003", "Graphic cotton tee", "T-shirts", "S", "Cream", 14.0, 6.5, 8, 10, "Palm & Thread"),
    ("SH-004", "Mandarin collar shirt", "Shirts", "XL", "Stone", 27.0, 14.0, 2, 8, "Maison Textile"),
    ("TR-004", "Lightweight summer trouser", "Trousers", "S", "Khaki", 25.0, 12.0, 25, 9, "Desert Loom"),
    ("DR-004", "Occasion maxi dress", "Dresses", "L", "Burgundy", 62.0, 31.0, 5, 6, "Maison Textile"),
    ("TS-004", "Organic cotton polo", "T-shirts", "XL", "Navy", 19.0, 9.0, 33, 12, "Cotton House"),
]

CUSTOMERS = [
    "Safa Boutique", "Kuwait City Apparel", "Mariam Al-Sabah", "The Wardrobe",
    "Pearl Retail Group", "Noura Trading", "Al Waha Uniforms", "Coastal Stores",
]


def reset_demo_data(db: Session) -> None:
    db.execute(delete(OrderItem))
    db.execute(delete(Order))
    db.execute(delete(StockMovement))
    db.execute(delete(Product))
    db.execute(delete(Setting))
    products = [
        Product(
            sku=sku, name=name, category=category, size=size, colour=colour,
            price=price, cost=cost, quantity=quantity, reorder_level=reorder,
            supplier=supplier,
        )
        for sku, name, category, size, colour, price, cost, quantity, reorder, supplier in PRODUCT_SEEDS
    ]
    db.add_all(products)
    db.flush()
    rng = random.Random(42)
    today = date.today()
    fulfilled_movements: list[StockMovement] = []
    fulfilled_units: dict[int, int] = {}
    for index in range(72):
        order_date = today - timedelta(days=rng.randrange(0, 210))
        order = Order(
            order_number=f"GQ-{today.year}-{index + 1:04d}",
            order_date=order_date,
            customer=CUSTOMERS[index % len(CUSTOMERS)],
            status=rng.choices(["completed", "processing", "cancelled"], [0.72, 0.21, 0.07])[0],
            total=0,
        )
        db.add(order)
        db.flush()
        selected = rng.sample(products, rng.randint(1, 3))
        for product in selected:
            quantity = rng.randint(1, 4)
            db.add(OrderItem(order_id=order.id, product_id=product.id, quantity=quantity, unit_price=product.price))
            order.total += product.price * quantity
            if order.status == "completed":
                fulfilled_units[product.id] = fulfilled_units.get(product.id, 0) + quantity
                fulfilled_movements.append(StockMovement(
                    product_id=product.id,
                    quantity_delta=-quantity,
                    reason="Order completed",
                    reference=order.order_number,
                    created_at=datetime.combine(order_date, datetime.min.time()),
                ))
    opening_movements = [
        StockMovement(
            product_id=product.id,
            quantity_delta=product.quantity + fulfilled_units.get(product.id, 0),
            reason="Opening demo balance",
            reference="SEED-2026",
            created_at=utcnow() - timedelta(days=210),
        )
        for product in products
    ]
    db.add_all([*opening_movements, *fulfilled_movements])
    db.add_all([
        Setting(key="company_name", value=os.getenv("COMPANY_NAME", "Northstar Garments")),
        Setting(key="currency", value=os.getenv("CURRENCY", "KWD")),
        Setting(key="theme", value="light"),
        Setting(key="reporting_frequency", value="Manual / on-demand"),
    ])
    db.commit()
