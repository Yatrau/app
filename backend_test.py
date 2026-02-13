#!/usr/bin/env python3

import requests
import sys
import json
import tempfile
import os
from datetime import datetime
from io import StringIO

class FinanceAppTester:
    def __init__(self, base_url="https://budgetpal-430.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.session_token = None
        self.user_id = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None, use_session=False):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        headers = {}
        
        # Set content type for JSON requests
        if not files:
            headers['Content-Type'] = 'application/json'
        
        # Use session token or JWT token
        if use_session and self.session_token:
            headers['Authorization'] = f'Bearer {self.session_token}'
        elif self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    # Remove Content-Type for file uploads
                    headers.pop('Content-Type', None)
                    response = requests.post(url, headers=headers, files=files)
                else:
                    response = requests.post(url, json=data, headers=headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            response_data = {}
            
            try:
                response_data = response.json()
            except:
                response_data = {"text": response.text}

            details = f"Status: {response.status_code}"
            if not success:
                details += f", Expected: {expected_status}, Response: {response_data}"

            self.log_test(name, success, details)
            return success, response_data

        except Exception as e:
            self.log_test(name, False, f"Error: {str(e)}")
            return False, {}

    def test_auth_register(self):
        """Test user registration"""
        timestamp = int(datetime.now().timestamp())
        data = {
            "email": f"test_user_{timestamp}@example.com",
            "password": "TestPass123!",
            "name": f"Test User {timestamp}"
        }
        
        success, response = self.run_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data=data
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            return True
        return False

    def test_auth_login(self):
        """Test user login with existing credentials"""
        # Try to login with a test user
        data = {
            "email": "test@example.com",
            "password": "testpass123"
        }
        
        success, response = self.run_test(
            "User Login",
            "POST", 
            "auth/login",
            200,
            data=data
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            return True
        return False

    def test_auth_me(self):
        """Test getting current user info"""
        print(f"🔍 Debug: Using token: {self.token[:20] if self.token else 'None'}...")
        
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        
        if success and 'user_id' in response:
            self.user_id = response['user_id']
            print(f"🔍 Debug: Got user_id: {self.user_id}")
            return True
        else:
            print(f"🔍 Debug: Auth failed. Response: {response}")
        return False

    def test_expense_crud(self):
        """Test expense CRUD operations"""
        # Create expense
        expense_data = {
            "amount": 25.50,
            "category": "Food",
            "description": "Test lunch expense",
            "date": "2024-01-15"
        }
        
        success, response = self.run_test(
            "Create Expense",
            "POST",
            "expenses",
            200,  # Backend returns 200, not 201
            data=expense_data
        )
        
        if not success:
            return False
            
        expense_id = response.get('expense_id')
        if not expense_id:
            self.log_test("Create Expense - Get ID", False, "No expense_id in response")
            return False

        # Get all expenses
        success, _ = self.run_test(
            "Get All Expenses",
            "GET",
            "expenses",
            200
        )
        
        if not success:
            return False

        # Get specific expense
        success, _ = self.run_test(
            "Get Specific Expense",
            "GET",
            f"expenses/{expense_id}",
            200
        )
        
        if not success:
            return False

        # Update expense
        update_data = {
            "amount": 30.00,
            "description": "Updated test lunch expense"
        }
        
        success, _ = self.run_test(
            "Update Expense",
            "PUT",
            f"expenses/{expense_id}",
            200,
            data=update_data
        )
        
        if not success:
            return False

        # Delete expense
        success, _ = self.run_test(
            "Delete Expense",
            "DELETE",
            f"expenses/{expense_id}",
            200
        )
        
        return success

    def test_investment_crud(self):
        """Test investment CRUD operations"""
        # Create investment
        investment_data = {
            "asset_name": "Apple Inc.",
            "asset_type": "Stock",
            "quantity": 10.0,
            "purchase_price": 150.00,
            "purchase_date": "2024-01-10",
            "current_price": 155.00
        }
        
        success, response = self.run_test(
            "Create Investment",
            "POST",
            "investments",
            200,  # Backend returns 200, not 201
            data=investment_data
        )
        
        if not success:
            return False
            
        investment_id = response.get('investment_id')
        if not investment_id:
            self.log_test("Create Investment - Get ID", False, "No investment_id in response")
            return False

        # Get all investments
        success, _ = self.run_test(
            "Get All Investments",
            "GET",
            "investments",
            200
        )
        
        if not success:
            return False

        # Update investment
        update_data = {
            "current_price": 160.00,
            "quantity": 12.0
        }
        
        success, _ = self.run_test(
            "Update Investment",
            "PUT",
            f"investments/{investment_id}",
            200,
            data=update_data
        )
        
        if not success:
            return False

        # Delete investment
        success, _ = self.run_test(
            "Delete Investment",
            "DELETE",
            f"investments/{investment_id}",
            200
        )
        
        return success

    def test_csv_import(self):
        """Test CSV import functionality"""
        # Create a test CSV file
        csv_content = """asset_name,asset_type,quantity,purchase_price,purchase_date,current_price
Microsoft Corp,Stock,5,200.00,2024-01-05,210.00
Tesla Inc,Stock,2,250.00,2024-01-08,245.00
Bitcoin,Crypto,0.1,45000.00,2024-01-12,46000.00"""
        
        # Create temporary file
        with tempfile.NamedTemporaryFile(mode='w', suffix='.csv', delete=False) as f:
            f.write(csv_content)
            temp_file_path = f.name
        
        try:
            with open(temp_file_path, 'rb') as f:
                files = {'file': ('test_investments.csv', f, 'text/csv')}
                success, response = self.run_test(
                    "Import CSV Investments",
                    "POST",
                    "investments/import-csv",
                    200,
                    files=files
                )
            
            return success
        finally:
            # Clean up temp file
            os.unlink(temp_file_path)

    def test_portfolio_summary(self):
        """Test portfolio summary calculations"""
        success, response = self.run_test(
            "Get Portfolio Summary",
            "GET",
            "investments/portfolio/summary",
            200
        )
        
        if success:
            required_fields = ['total_invested', 'current_value', 'total_gain', 'roi_percentage']
            for field in required_fields:
                if field not in response:
                    self.log_test(f"Portfolio Summary - {field}", False, f"Missing field: {field}")
                    return False
            
            self.log_test("Portfolio Summary - All Fields Present", True)
        
        return success

    def test_monthly_reports(self):
        """Test monthly expense reports"""
        success, response = self.run_test(
            "Get Monthly Reports",
            "GET",
            "expenses/reports/monthly",
            200
        )
        
        if success and isinstance(response, list):
            self.log_test("Monthly Reports - Valid Response", True)
            return True
        elif success:
            self.log_test("Monthly Reports - Invalid Format", False, "Response is not a list")
        
        return success

    def test_expense_categories(self):
        """Test expense creation with different categories"""
        categories = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Bills', 'Healthcare', 'Education', 'Other']
        
        for category in categories:
            expense_data = {
                "amount": 10.00,
                "category": category,
                "description": f"Test {category} expense",
                "date": "2024-01-15"
            }
            
            success, response = self.run_test(
                f"Create Expense - {category}",
                "POST",
                "expenses",
                200,  # Backend returns 200, not 201
                data=expense_data
            )
            
            if not success:
                return False
                
            # Clean up - delete the expense
            if 'expense_id' in response:
                self.run_test(
                    f"Cleanup Expense - {category}",
                    "DELETE",
                    f"expenses/{response['expense_id']}",
                    200
                )
        
        return True

    def test_investment_types(self):
        """Test investment creation with different asset types"""
        asset_types = ['Stock', 'Bond', 'Mutual Fund', 'ETF', 'Crypto', 'Real Estate', 'Other']
        
        for asset_type in asset_types:
            investment_data = {
                "asset_name": f"Test {asset_type}",
                "asset_type": asset_type,
                "quantity": 1.0,
                "purchase_price": 100.00,
                "purchase_date": "2024-01-10",
                "current_price": 105.00
            }
            
            success, response = self.run_test(
                f"Create Investment - {asset_type}",
                "POST",
                "investments",
                200,  # Backend returns 200, not 201
                data=investment_data
            )
            
            if not success:
                return False
                
            # Clean up - delete the investment
            if 'investment_id' in response:
                self.run_test(
                    f"Cleanup Investment - {asset_type}",
                    "DELETE",
                    f"investments/{response['investment_id']}",
                    200
                )
        
        return True

    def test_error_handling(self):
        """Test API error handling"""
        # Test invalid expense data
        invalid_expense = {
            "amount": -10.00,  # Negative amount should fail
            "category": "Food",
            "description": "Invalid expense"
        }
        
        success, _ = self.run_test(
            "Invalid Expense - Negative Amount",
            "POST",
            "expenses",
            422,  # Validation error
            data=invalid_expense
        )
        
        # Test accessing non-existent expense
        success2, _ = self.run_test(
            "Non-existent Expense",
            "GET",
            "expenses/nonexistent_id",
            404
        )
        
        # Test accessing non-existent investment
        success3, _ = self.run_test(
            "Non-existent Investment",
            "GET",
            "investments/nonexistent_id",
            404
        )
        
        return success and success2 and success3

    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting Finance App Backend Tests")
        print(f"📍 Testing API at: {self.api_url}")
        print("=" * 60)
        
        # Authentication tests
        print("\n🔐 Authentication Tests")
        if not self.test_auth_register():
            print("❌ Registration failed, trying login...")
            if not self.test_auth_login():
                print("❌ Both registration and login failed, stopping tests")
                return False
        
        if not self.test_auth_me():
            print("❌ Cannot get user info, stopping tests")
            return False
        
        # Core functionality tests
        print("\n💰 Expense Management Tests")
        self.test_expense_crud()
        self.test_expense_categories()
        
        print("\n📈 Investment Management Tests")
        self.test_investment_crud()
        self.test_investment_types()
        self.test_csv_import()
        self.test_portfolio_summary()
        
        print("\n📊 Reporting Tests")
        self.test_monthly_reports()
        
        print("\n🚨 Error Handling Tests")
        self.test_error_handling()
        
        # Print summary
        print("\n" + "=" * 60)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print(f"⚠️  {self.tests_run - self.tests_passed} tests failed")
            return False

def main():
    tester = FinanceAppTester()
    success = tester.run_all_tests()
    
    # Save detailed results
    with open('/app/backend_test_results.json', 'w') as f:
        json.dump({
            'summary': {
                'total_tests': tester.tests_run,
                'passed_tests': tester.tests_passed,
                'success_rate': (tester.tests_passed / tester.tests_run * 100) if tester.tests_run > 0 else 0
            },
            'detailed_results': tester.test_results
        }, f, indent=2)
    
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())