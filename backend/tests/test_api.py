import io
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.database import Base, get_db
from backend.app.main import app
from backend.app.seed import reset_demo_data


@pytest.fixture()
def client():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestSession = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=test_engine)
    with TestSession() as db:
        reset_demo_data(db)

    def override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        test_client.close()
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


def test_health_and_dashboard_calculations(client):
    assert client.get("/api/health").json()["status"] == "ok"
    response = client.get("/api/dashboard")
    assert response.status_code == 200
    data = response.json()
    assert data["metrics"]["inventory_value"] > 0
    assert data["metrics"]["units_sold"] > 0
    assert data["metrics"]["revenue"] >= 0
    assert "Completed orders only" in data["metrics"]["revenue_definition"]
    sales = client.get("/api/sales", params={"start_date": data["period"]["start_date"], "end_date": data["period"]["end_date"]}).json()
    assert round(sum(row["revenue"] for row in sales["trends"]), 2) == data["metrics"]["revenue"]


def test_product_filter_pagination_and_stock_validation(client):
    page = client.get("/api/products", params={"category": "Jeans", "page_size": 1})
    assert page.status_code == 200
    assert page.json()["total"] == 3
    assert len(page.json()["items"]) == 1
    product = page.json()["items"][0]
    invalid = client.post("/api/stock-movements", params={"product_id": product["id"]}, json={"quantity_delta": -99999, "reason": "Damaged"})
    assert invalid.status_code == 422
    adjustment = client.post("/api/stock-movements", params={"product_id": product["id"]}, json={"quantity_delta": 2, "reason": "Stock received"})
    assert adjustment.status_code == 201
    assert adjustment.json()["product"]["quantity"] == product["quantity"] + 2
    movements = client.get("/api/stock-movements", params={"product_id": product["id"]}).json()
    assert movements[0]["reason"] == "Stock received"


def test_seeded_stock_movement_ledger_reconciles_to_balances(client):
    products = client.get("/api/products", params={"page_size": 100}).json()["items"]
    for product in products:
        movements = client.get("/api/stock-movements", params={"product_id": product["id"], "limit": 200}).json()
        assert sum(movement["quantity_delta"] for movement in movements) == product["quantity"]


def test_assistant_answers_are_grounded_in_demo_queries(client):
    response = client.post("/api/assistant/chat", json={"question": "Which products need restocking?"})
    assert response.status_code == 200
    result = response.json()
    assert result["mode"] == "demo"
    assert result["period"] == "Current inventory"
    assert result["sources"]
    assert "products are at or below their reorder point" in result["answer"]
    assert client.post("/api/assistant/chat", json={"question": "?"}).status_code == 422


def test_sales_filter_and_report_csv_and_excel(client):
    sales = client.get("/api/sales", params={"category": "Shirts", "granularity": "monthly"})
    assert sales.status_code == 200
    assert all(row["period"][:4].isdigit() for row in sales.json()["trends"])
    report_body = {"start_date": None, "end_date": None, "category": None}
    csv_response = client.post("/api/reports/sales?format=csv", json=report_body)
    assert csv_response.status_code == 200
    assert b"order_number" in csv_response.content
    excel_response = client.post("/api/reports/inventory?format=xlsx", json=report_body)
    assert excel_response.status_code == 200
    from openpyxl import load_workbook

    workbook = load_workbook(io.BytesIO(excel_response.content), read_only=True)
    assert workbook.sheetnames == ["Inventory"]
    assert client.post("/api/reports/sales?format=pdf", json=report_body).status_code == 422
    assert client.post("/api/reports/sales", json={"start_date": date.today().isoformat(), "end_date": "2020-01-01"}).status_code == 422


def test_order_completion_and_cancel_update_inventory_consistently(client):
    pending_orders = client.get("/api/orders", params={"status": "processing", "page_size": 100}).json()["items"]
    balances = {product["sku"]: product["quantity"] for product in client.get("/api/products", params={"page_size": 100}).json()["items"]}
    pending = next(order for order in pending_orders if all(balances[item["sku"]] >= item["quantity"] for item in order["items"]))
    before_product = client.get("/api/products", params={"search": pending["items"][0]["sku"]}).json()["items"][0]
    completed = client.put(f"/api/orders/{pending['id']}/status", json={"status": "completed"})
    assert completed.status_code == 200
    after_complete = client.get("/api/products", params={"search": pending["items"][0]["sku"]}).json()["items"][0]
    assert after_complete["quantity"] == before_product["quantity"] - pending["items"][0]["quantity"]
    cancelled = client.put(f"/api/orders/{pending['id']}/status", json={"status": "cancelled"})
    assert cancelled.status_code == 200
    after_cancel = client.get("/api/products", params={"search": pending["items"][0]["sku"]}).json()["items"][0]
    assert after_cancel["quantity"] == before_product["quantity"]


def test_settings_are_validated_and_resettable(client):
    assert client.get("/api/settings").json()["currency"] == "KWD"
    assert client.put("/api/settings", json={"currency": "XYZ"}).status_code == 422
    assert client.put("/api/settings", json={"reporting_frequency": "daily"}).status_code == 422
    saved = client.put("/api/settings", json={"currency": "INR", "theme": "dark"})
    assert saved.status_code == 200
    assert saved.json()["currency"] == "INR"
    assert saved.json()["theme"] == "dark"
    answer = client.post("/api/assistant/chat", json={"question": "Summarise this month's performance."}).json()
    assert "₹" in answer["answer"]
    assert client.post("/api/settings/reset").status_code == 200
    assert client.get("/api/products").json()["total"] == 22


def test_assistant_supports_product_sales_and_inventory_value_questions(client):
    top_products = client.post("/api/assistant/chat", json={"question": "What were the top-selling products this month?"})
    assert top_products.status_code == 200
    assert top_products.json()["period"].startswith(date.today().replace(day=1).isoformat())
    inventory_value = client.post("/api/assistant/chat", json={"question": "Which products have the highest inventory value?"})
    assert inventory_value.status_code == 200
    assert inventory_value.json()["period"] == "Current inventory"
    assert inventory_value.json()["sources"]
