import React, { useState, useEffect } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { API } from '../App';
import { toast } from 'sonner';
import Layout from '../components/Layout';

const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Bills', 'Healthcare', 'Education', 'Other'];

export default function Expenses({ user }) {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);

  useEffect(() => {
    fetchExpenses();
  }, []);

  const fetchExpenses = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const response = await fetch(`${API}/expenses`, {
        credentials: 'include',
        headers
      });
      const data = await response.json();
      setExpenses(data);
    } catch (error) {
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const data = {
      amount: parseFloat(formData.get('amount')),
      category: formData.get('category'),
      description: formData.get('description'),
      date: formData.get('date')
    };

    try {
      const token = localStorage.getItem('token');
      const headers = {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` })
      };

      const url = editingExpense ? `${API}/expenses/${editingExpense.expense_id}` : `${API}/expenses`;
      const method = editingExpense ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers,
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) throw new Error('Failed to save expense');

      toast.success(editingExpense ? 'Expense updated!' : 'Expense added!');
      setDialogOpen(false);
      setEditingExpense(null);
      fetchExpenses();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleDelete = async (expenseId) => {
    if (!window.confirm('Are you sure you want to delete this expense?')) return;

    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const response = await fetch(`${API}/expenses/${expenseId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers
      });

      if (!response.ok) throw new Error('Failed to delete expense');

      toast.success('Expense deleted!');
      fetchExpenses();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openEditDialog = (expense) => {
    setEditingExpense(expense);
    setDialogOpen(true);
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
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-4xl font-bold text-gray-900" data-testid="expenses-title">Expenses</h1>
            <p className="text-gray-600 mt-2">Track and manage your daily expenses</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) setEditingExpense(null);
          }}>
            <DialogTrigger asChild>
              <Button className="bg-emerald-600 hover:bg-emerald-700" data-testid="add-expense-dialog-btn">
                Add Expense
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingExpense ? 'Edit Expense' : 'Add New Expense'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="amount">Amount</Label>
                  <Input
                    id="amount"
                    name="amount"
                    type="number"
                    step="0.01"
                    defaultValue={editingExpense?.amount}
                    required
                    data-testid="expense-amount-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category</Label>
                  <Select name="category" defaultValue={editingExpense?.category || CATEGORIES[0]} required>
                    <SelectTrigger data-testid="expense-category-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Input
                    id="description"
                    name="description"
                    defaultValue={editingExpense?.description}
                    required
                    data-testid="expense-description-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="date">Date</Label>
                  <Input
                    id="date"
                    name="date"
                    type="date"
                    defaultValue={editingExpense?.date || new Date().toISOString().split('T')[0]}
                    required
                    data-testid="expense-date-input"
                  />
                </div>
                <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" data-testid="expense-submit-btn">
                  {editingExpense ? 'Update Expense' : 'Add Expense'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Expenses</CardTitle>
          </CardHeader>
          <CardContent>
            {expenses.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <p className="text-lg">No expenses yet</p>
                <p className="text-sm mt-2">Click "Add Expense" to get started</p>
              </div>
            ) : (
              <div className="space-y-4">
                {expenses.map(expense => (
                  <div
                    key={expense.expense_id}
                    className="flex items-center justify-between p-4 border rounded-lg hover:shadow-md transition-shadow"
                    data-testid={`expense-item-${expense.expense_id}`}
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <span className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-medium">
                          {expense.category}
                        </span>
                        <h3 className="font-semibold text-gray-900">{expense.description}</h3>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">{expense.date}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xl font-bold text-gray-900" data-testid={`expense-amount-${expense.expense_id}`}>
                        ${expense.amount.toFixed(2)}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => openEditDialog(expense)}
                          variant="outline"
                          size="sm"
                          data-testid={`edit-expense-${expense.expense_id}`}
                        >
                          Edit
                        </Button>
                        <Button
                          onClick={() => handleDelete(expense.expense_id)}
                          variant="destructive"
                          size="sm"
                          data-testid={`delete-expense-${expense.expense_id}`}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}