from fastapi import FastAPI, APIRouter, HTTPException, Depends, Response, Cookie, File, UploadFile, Header
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, field_validator
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
from passlib.context import CryptContext
from jose import jwt, JWTError
import requests
import pandas as pd
from io import StringIO

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
SECRET_KEY = os.environ.get('SECRET_KEY', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"

app = FastAPI()
api_router = APIRouter(prefix="/api")

# Models
class UserCreate(BaseModel):
    email: str
    password: str
    name: str

class UserLogin(BaseModel):
    email: str
    password: str

class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    created_at: datetime

class SessionData(BaseModel):
    session_id: str

class ExpenseCreate(BaseModel):
    amount: float
    category: str
    description: str
    date: Optional[str] = None
    
    @field_validator('amount')
    def amount_must_be_positive(cls, v):
        if v <= 0:
            raise ValueError('Amount must be positive')
        return v

class ExpenseUpdate(BaseModel):
    amount: Optional[float] = None
    category: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None

class Expense(BaseModel):
    expense_id: str
    user_id: str
    amount: float
    category: str
    description: str
    date: str
    created_at: datetime

class InvestmentCreate(BaseModel):
    asset_name: str
    asset_type: str  # stock, bond, mutual_fund, crypto, etc.
    quantity: float
    purchase_price: float
    purchase_date: str
    current_price: Optional[float] = None

class InvestmentUpdate(BaseModel):
    asset_name: Optional[str] = None
    asset_type: Optional[str] = None
    quantity: Optional[float] = None
    purchase_price: Optional[float] = None
    purchase_date: Optional[str] = None
    current_price: Optional[float] = None

class Investment(BaseModel):
    investment_id: str
    user_id: str
    asset_name: str
    asset_type: str
    quantity: float
    purchase_price: float
    purchase_date: str
    current_price: Optional[float] = None
    created_at: datetime

class MonthlyReport(BaseModel):
    month: str
    total_expenses: float
    category_breakdown: dict
    expense_count: int

# Helper Functions
def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(days=7)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(authorization: Optional[str] = Header(None), session_token: Optional[str] = Cookie(None)) -> User:
    # Check Authorization header first, then session cookie
    credentials = None
    
    # Extract Bearer token from Authorization header
    if authorization and authorization.startswith("Bearer "):
        credentials = authorization.split(" ")[1]
    elif session_token:
        credentials = session_token
    
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    # Check if it's a session token in database
    session_doc = await db.user_sessions.find_one({"session_token": credentials}, {"_id": 0})
    if session_doc:
        expires_at = session_doc["expires_at"]
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="Session expired")
        
        user_doc = await db.users.find_one({"user_id": session_doc["user_id"]}, {"_id": 0})
        if not user_doc:
            raise HTTPException(status_code=401, detail="User not found")
        return User(**user_doc)
    
    # Try JWT token
    try:
        payload = jwt.decode(credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user_doc)

# Auth Routes
@api_router.post("/auth/register")
async def register(user_data: UserCreate):
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed_pwd = hash_password(user_data.password)
    
    user_doc = {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "password_hash": hashed_pwd,
        "picture": None,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.users.insert_one(user_doc)
    
    token = create_access_token({"sub": user_id})
    return {"access_token": token, "token_type": "bearer"}

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user_doc = await db.users.find_one({"email": credentials.email})
    if not user_doc or not verify_password(credentials.password, user_doc["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    token = create_access_token({"sub": user_doc["user_id"]})
    return {"access_token": token, "token_type": "bearer"}

@api_router.post("/auth/google/session")
async def google_auth_session(session_data: SessionData, response: Response):
    # REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    try:
        headers = {"X-Session-ID": session_data.session_id}
        resp = requests.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers=headers,
            timeout=10
        )
        resp.raise_for_status()
        oauth_data = resp.json()
        
        # Check if user exists
        user_doc = await db.users.find_one({"email": oauth_data["email"]}, {"_id": 0})
        
        if user_doc:
            user_id = user_doc["user_id"]
            # Update user info
            await db.users.update_one(
                {"user_id": user_id},
                {"$set": {"name": oauth_data["name"], "picture": oauth_data["picture"]}}
            )
        else:
            # Create new user
            user_id = f"user_{uuid.uuid4().hex[:12]}"
            user_doc = {
                "user_id": user_id,
                "email": oauth_data["email"],
                "name": oauth_data["name"],
                "picture": oauth_data["picture"],
                "created_at": datetime.now(timezone.utc)
            }
            await db.users.insert_one(user_doc)
        
        # Store session
        session_token = oauth_data["session_token"]
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        
        await db.user_sessions.insert_one({
            "user_id": user_id,
            "session_token": session_token,
            "expires_at": expires_at,
            "created_at": datetime.now(timezone.utc)
        })
        
        # Set httpOnly cookie
        response.set_cookie(
            key="session_token",
            value=session_token,
            httponly=True,
            secure=True,
            samesite="none",
            path="/",
            max_age=7*24*60*60
        )
        
        user_result = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        return User(**user_result)
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Authentication failed: {str(e)}")

@api_router.get("/auth/me", response_model=User)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@api_router.post("/auth/logout")
async def logout(response: Response, session_token: Optional[str] = Cookie(None)):
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie(key="session_token", path="/")
    return {"message": "Logged out successfully"}

# Expense Routes
@api_router.post("/expenses", response_model=Expense)
async def create_expense(expense: ExpenseCreate, current_user: User = Depends(get_current_user)):
    expense_id = f"exp_{uuid.uuid4().hex[:12]}"
    expense_date = expense.date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    expense_doc = {
        "expense_id": expense_id,
        "user_id": current_user.user_id,
        "amount": expense.amount,
        "category": expense.category,
        "description": expense.description,
        "date": expense_date,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.expenses.insert_one(expense_doc)
    return Expense(**expense_doc)

@api_router.get("/expenses", response_model=List[Expense])
async def get_expenses(current_user: User = Depends(get_current_user)):
    expenses = await db.expenses.find({"user_id": current_user.user_id}, {"_id": 0}).sort("date", -1).to_list(1000)
    return [Expense(**exp) for exp in expenses]

@api_router.get("/expenses/{expense_id}", response_model=Expense)
async def get_expense(expense_id: str, current_user: User = Depends(get_current_user)):
    expense = await db.expenses.find_one({"expense_id": expense_id, "user_id": current_user.user_id}, {"_id": 0})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    return Expense(**expense)

@api_router.put("/expenses/{expense_id}", response_model=Expense)
async def update_expense(expense_id: str, expense_update: ExpenseUpdate, current_user: User = Depends(get_current_user)):
    expense = await db.expenses.find_one({"expense_id": expense_id, "user_id": current_user.user_id})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    
    update_data = {k: v for k, v in expense_update.model_dump().items() if v is not None}
    if update_data:
        await db.expenses.update_one({"expense_id": expense_id}, {"$set": update_data})
    
    updated_expense = await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0})
    return Expense(**updated_expense)

@api_router.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str, current_user: User = Depends(get_current_user)):
    result = await db.expenses.delete_one({"expense_id": expense_id, "user_id": current_user.user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Expense not found")
    return {"message": "Expense deleted successfully"}

@api_router.get("/expenses/reports/monthly", response_model=List[MonthlyReport])
async def get_monthly_reports(current_user: User = Depends(get_current_user)):
    expenses = await db.expenses.find({"user_id": current_user.user_id}, {"_id": 0}).to_list(10000)
    
    # Group by month
    monthly_data = {}
    for exp in expenses:
        month = exp["date"][:7]  # YYYY-MM
        if month not in monthly_data:
            monthly_data[month] = {"total": 0, "categories": {}, "count": 0}
        
        monthly_data[month]["total"] += exp["amount"]
        monthly_data[month]["count"] += 1
        
        category = exp["category"]
        if category not in monthly_data[month]["categories"]:
            monthly_data[month]["categories"][category] = 0
        monthly_data[month]["categories"][category] += exp["amount"]
    
    reports = [
        MonthlyReport(
            month=month,
            total_expenses=data["total"],
            category_breakdown=data["categories"],
            expense_count=data["count"]
        )
        for month, data in sorted(monthly_data.items(), reverse=True)
    ]
    
    return reports

# Investment Routes
@api_router.post("/investments", response_model=Investment)
async def create_investment(investment: InvestmentCreate, current_user: User = Depends(get_current_user)):
    investment_id = f"inv_{uuid.uuid4().hex[:12]}"
    
    investment_doc = {
        "investment_id": investment_id,
        "user_id": current_user.user_id,
        "asset_name": investment.asset_name,
        "asset_type": investment.asset_type,
        "quantity": investment.quantity,
        "purchase_price": investment.purchase_price,
        "purchase_date": investment.purchase_date,
        "current_price": investment.current_price or investment.purchase_price,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.investments.insert_one(investment_doc)
    return Investment(**investment_doc)

@api_router.get("/investments", response_model=List[Investment])
async def get_investments(current_user: User = Depends(get_current_user)):
    investments = await db.investments.find({"user_id": current_user.user_id}, {"_id": 0}).sort("purchase_date", -1).to_list(1000)
    return [Investment(**inv) for inv in investments]

@api_router.get("/investments/{investment_id}", response_model=Investment)
async def get_investment(investment_id: str, current_user: User = Depends(get_current_user)):
    investment = await db.investments.find_one({"investment_id": investment_id, "user_id": current_user.user_id}, {"_id": 0})
    if not investment:
        raise HTTPException(status_code=404, detail="Investment not found")
    return Investment(**investment)

@api_router.put("/investments/{investment_id}", response_model=Investment)
async def update_investment(investment_id: str, investment_update: InvestmentUpdate, current_user: User = Depends(get_current_user)):
    investment = await db.investments.find_one({"investment_id": investment_id, "user_id": current_user.user_id})
    if not investment:
        raise HTTPException(status_code=404, detail="Investment not found")
    
    update_data = {k: v for k, v in investment_update.model_dump().items() if v is not None}
    if update_data:
        await db.investments.update_one({"investment_id": investment_id}, {"$set": update_data})
    
    updated_investment = await db.investments.find_one({"investment_id": investment_id}, {"_id": 0})
    return Investment(**updated_investment)

@api_router.delete("/investments/{investment_id}")
async def delete_investment(investment_id: str, current_user: User = Depends(get_current_user)):
    result = await db.investments.delete_one({"investment_id": investment_id, "user_id": current_user.user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Investment not found")
    return {"message": "Investment deleted successfully"}

@api_router.post("/investments/import-csv")
async def import_investments_csv(file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")
    
    try:
        contents = await file.read()
        df = pd.read_csv(StringIO(contents.decode('utf-8')))
        
        # Expected columns: asset_name, asset_type, quantity, purchase_price, purchase_date, current_price (optional)
        required_cols = ['asset_name', 'asset_type', 'quantity', 'purchase_price', 'purchase_date']
        if not all(col in df.columns for col in required_cols):
            raise HTTPException(status_code=400, detail=f"CSV must contain columns: {', '.join(required_cols)}")
        
        imported_count = 0
        for _, row in df.iterrows():
            investment_id = f"inv_{uuid.uuid4().hex[:12]}"
            investment_doc = {
                "investment_id": investment_id,
                "user_id": current_user.user_id,
                "asset_name": str(row['asset_name']),
                "asset_type": str(row['asset_type']),
                "quantity": float(row['quantity']),
                "purchase_price": float(row['purchase_price']),
                "purchase_date": str(row['purchase_date']),
                "current_price": float(row.get('current_price', row['purchase_price'])),
                "created_at": datetime.now(timezone.utc)
            }
            await db.investments.insert_one(investment_doc)
            imported_count += 1
        
        return {"message": f"Successfully imported {imported_count} investments"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing CSV: {str(e)}")

@api_router.get("/investments/portfolio/summary")
async def get_portfolio_summary(current_user: User = Depends(get_current_user)):
    investments = await db.investments.find({"user_id": current_user.user_id}, {"_id": 0}).to_list(10000)
    
    total_invested = sum(inv["purchase_price"] * inv["quantity"] for inv in investments)
    current_value = sum(inv["current_price"] * inv["quantity"] for inv in investments)
    total_gain = current_value - total_invested
    roi = (total_gain / total_invested * 100) if total_invested > 0 else 0
    
    # Group by asset type
    by_type = {}
    for inv in investments:
        asset_type = inv["asset_type"]
        if asset_type not in by_type:
            by_type[asset_type] = {"invested": 0, "current": 0, "count": 0}
        by_type[asset_type]["invested"] += inv["purchase_price"] * inv["quantity"]
        by_type[asset_type]["current"] += inv["current_price"] * inv["quantity"]
        by_type[asset_type]["count"] += 1
    
    return {
        "total_invested": round(total_invested, 2),
        "current_value": round(current_value, 2),
        "total_gain": round(total_gain, 2),
        "roi_percentage": round(roi, 2),
        "by_asset_type": by_type,
        "total_assets": len(investments)
    }

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()