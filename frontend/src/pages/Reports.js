import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { API } from '../App';
import { toast } from 'sonner';
import Layout from '../components/Layout';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];

export default function Reports({ user }) {
  const [monthlyReports, setMonthlyReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const response = await fetch(`${API}/expenses/reports/monthly`, {
        credentials: 'include',
        headers
      });
      const data = await response.json();
      setMonthlyReports(data);
    } catch (error) {
      toast.error('Failed to load reports');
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

  const currentMonthReport = monthlyReports[0];
  const chartData = monthlyReports.slice(0, 6).reverse().map(report => ({
    month: report.month,
    total: report.total_expenses
  }));

  const categoryData = currentMonthReport
    ? Object.entries(currentMonthReport.category_breakdown).map(([name, value]) => ({
        name,
        value
      }))
    : [];

  return (
    <Layout user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-4xl font-bold text-gray-900" data-testid="reports-title">Monthly Reports</h1>
          <p className="text-gray-600 mt-2">Analyze your spending patterns</p>
        </div>

        {monthlyReports.length === 0 ? (
          <Card>
            <CardContent className="py-12">
              <div className="text-center text-gray-500">
                <p className="text-lg">No expense data available</p>
                <p className="text-sm mt-2">Start adding expenses to see reports</p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Monthly Spending Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="total" fill="#10b981" name="Total Expenses ($)" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Current Month by Category</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Detailed Monthly Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {monthlyReports.map(report => (
                    <div
                      key={report.month}
                      className="p-4 border rounded-lg"
                      data-testid={`report-${report.month}`}
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">{report.month}</h3>
                          <p className="text-sm text-gray-500">{report.expense_count} transactions</p>
                        </div>
                        <div className="text-right">
                          <p className="text-2xl font-bold text-gray-900" data-testid={`report-total-${report.month}`}>
                            ${report.total_expenses.toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {Object.entries(report.category_breakdown).map(([category, amount]) => (
                          <div key={category} className="bg-gray-50 p-3 rounded">
                            <p className="text-xs text-gray-600">{category}</p>
                            <p className="text-sm font-semibold text-gray-900">${amount.toFixed(2)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </Layout>
  );
}