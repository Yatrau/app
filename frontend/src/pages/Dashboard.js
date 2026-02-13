import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { API } from '../App';
import { toast } from 'sonner';
import Layout from '../components/Layout';

export default function Dashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const [expensesRes, investmentsRes, portfolioRes] = await Promise.all([
        fetch(`${API}/expenses`, { credentials: 'include', headers }),
        fetch(`${API}/investments`, { credentials: 'include', headers }),
        fetch(`${API}/investments/portfolio/summary`, { credentials: 'include', headers })
      ]);

      const expenses = await expensesRes.json();
      const investments = await investmentsRes.json();
      const portfolio = await portfolioRes.json();

      const thisMonthExpenses = expenses.filter(exp => {
        const expDate = new Date(exp.date);
        const now = new Date();
        return expDate.getMonth() === now.getMonth() && expDate.getFullYear() === now.getFullYear();
      });

      const totalThisMonth = thisMonthExpenses.reduce((sum, exp) => sum + exp.amount, 0);

      setStats({
        totalExpenses: totalThisMonth,
        expenseCount: thisMonthExpenses.length,
        investmentValue: portfolio.current_value || 0,
        portfolioGain: portfolio.total_gain || 0,
        roi: portfolio.roi_percentage || 0
      });
    } catch (error) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout user={user}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout user={user}>
      <div className="space-y-8">
        <div>
          <h1 className="text-4xl font-bold text-gray-900" data-testid="dashboard-title">Welcome back, {user?.name || 'User'}!</h1>
          <p className="text-gray-600 mt-2">Here's your financial overview</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">This Month's Expenses</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900" data-testid="monthly-expenses">
                ${stats?.totalExpenses?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-gray-500 mt-1">{stats?.expenseCount || 0} transactions</p>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Portfolio Value</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900" data-testid="portfolio-value">
                ${stats?.investmentValue?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-emerald-600 mt-1">Current holdings</p>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Gain/Loss</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-bold ${stats?.portfolioGain >= 0 ? 'text-emerald-600' : 'text-red-600'}`} data-testid="portfolio-gain">
                ${stats?.portfolioGain?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-gray-500 mt-1">{stats?.roi?.toFixed(2) || '0.00'}% ROI</p>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                onClick={() => navigate('/expenses')}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-sm"
                size="sm"
                data-testid="add-expense-btn"
              >
                Add Expense
              </Button>
              <Button
                onClick={() => navigate('/investments')}
                variant="outline"
                className="w-full text-sm"
                size="sm"
                data-testid="add-investment-btn"
              >
                Add Investment
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-gray-500">
                <p>Your recent transactions will appear here</p>
                <Button
                  onClick={() => navigate('/expenses')}
                  variant="link"
                  className="mt-2 text-emerald-600"
                >
                  View all expenses →
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Investment Insights</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-gray-500">
                <p>Portfolio insights and recommendations</p>
                <Button
                  onClick={() => navigate('/investments')}
                  variant="link"
                  className="mt-2 text-emerald-600"
                >
                  View portfolio →
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}