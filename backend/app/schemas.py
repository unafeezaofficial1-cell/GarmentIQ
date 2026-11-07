from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ProductInput(BaseModel):
    sku: str = Field(min_length=2, max_length=32, pattern=r"^[A-Za-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=40)
    size: str = Field(min_length=1, max_length=16)
    colour: str = Field(min_length=2, max_length=32)
    price: float = Field(gt=0, le=100000)
    cost: float = Field(gt=0, le=100000)
    quantity: int = Field(ge=0, le=100000)
    reorder_level: int = Field(ge=0, le=100000)
    supplier: str = Field(min_length=2, max_length=100)


class ProductOut(ProductInput):
    id: int
    stock_status: str
    model_config = ConfigDict(from_attributes=True)


class StockAdjustment(BaseModel):
    quantity_delta: int = Field(ge=-100000, le=100000)
    reason: str = Field(min_length=2, max_length=80)

    @field_validator("quantity_delta")
    @classmethod
    def require_nonzero_change(cls, value: int) -> int:
        if value == 0:
            raise ValueError("quantity_delta must not be zero")
        return value


class OrderStatusUpdate(BaseModel):
    status: Literal["processing", "completed", "cancelled"]


class ChatInput(BaseModel):
    question: str = Field(min_length=3, max_length=1000)


class ReportRequest(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    category: str | None = Field(default=None, max_length=40)


class SettingsInput(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=100)
    currency: Literal["KWD", "INR", "USD", "AED", "EUR", "GBP", "SAR"] | None = None
    theme: Literal["light", "dark", "system"] | None = None
    reporting_frequency: Literal["Manual / on-demand"] | None = None
