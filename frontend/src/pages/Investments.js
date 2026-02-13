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

const ASSET_TYPES = ['Stock', 'Bond', 'Mutual Fund', 'ETF', 'Crypto', 'Real Estate', 'Other'];

export default function Investments({ user }) {
  const [investments, setInvestments] = useState([]);
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [editingInvestment, setEditingInvestment] = useState(null);
  const [uploadingCsv, setUploadingCsv] = useState(false);

  useEffect(() => {
    fetchInvestments();
    fetchPortfolio();
  }, []);

  const fetchInvestments = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const response = await fetch(`${API}/investments`, {
        credentials: 'include',
        headers
      });
      const data = await response.json();
      setInvestments(data);
    } catch (error) {
      toast.error('Failed to load investments');
    } finally {
      setLoading(false);
    }
  };

  const fetchPortfolio = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const response = await fetch(`${API}/investments/portfolio/summary`, {
        credentials: 'include',
        headers
      });
      const data = await response.json();
      setPortfolio(data);
    } catch (error) {
      console.error('Failed to load portfolio summary');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const data = {
      asset_name: formData.get('asset_name'),
      asset_type: formData.get('asset_type'),
      quantity: parseFloat(formData.get('quantity')),
      purchase_price: parseFloat(formData.get('purchase_price')),
      purchase_date: formData.get('purchase_date'),
      current_price: parseFloat(formData.get('current_price'))
    };

    try {
      const token = localStorage.getItem('token');
      const headers = {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` })
      };

      const url = editingInvestment ? `${API}/investments/${editingInvestment.investment_id}` : `${API}/investments`;
      const method = editingInvestment ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers,
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) throw new Error('Failed to save investment');

      toast.success(editingInvestment ? 'Investment updated!' : 'Investment added!');
      setDialogOpen(false);
      setEditingInvestment(null);
      fetchInvestments();
      fetchPortfolio();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleCsvUpload = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const file = formData.get('csv_file');

    if (!file) {
      toast.error('Please select a CSV file');
      return;
    }

    setUploadingCsv(true);
    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const uploadFormData = new FormData();
      uploadFormData.append('file', file);

      const response = await fetch(`${API}/investments/import-csv`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: uploadFormData
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to import CSV');
      }

      const result = await response.json();
      toast.success(result.message);
      setCsvDialogOpen(false);
      fetchInvestments();
      fetchPortfolio();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleDelete = async (investmentId) => {
    if (!window.confirm('Are you sure you want to delete this investment?')) return;

    try {
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const response = await fetch(`${API}/investments/${investmentId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers
      });

      if (!response.ok) throw new Error('Failed to delete investment');

      toast.success('Investment deleted!');
      fetchInvestments();
      fetchPortfolio();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openEditDialog = (investment) => {
    setEditingInvestment(investment);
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
            <h1 className="text-4xl font-bold text-gray-900" data-testid="investments-title">Investment Portfolio</h1>
            <p className="text-gray-600 mt-2">Manage and track your investments</p>
          </div>
          <div className="flex gap-2">
            <Dialog open={csvDialogOpen} onOpenChange={setCsvDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" data-testid="import-csv-btn">
                  Import CSV
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Import Investments from CSV</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-700 font-medium mb-2">Required CSV columns:</p>
                    <code className="text-xs bg-white p-2 rounded block">
                      asset_name, asset_type, quantity, purchase_price, purchase_date, current_price (optional)
                    </code>
                  </div>
                  <form onSubmit={handleCsvUpload} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="csv_file">Choose CSV File</Label>
                      <Input
                        id="csv_file"
                        name="csv_file"
                        type="file"
                        accept=".csv"
                        required
                        data-testid="csv-file-input"
                      />
                    </div>
                    <Button
                      type="submit"
                      className="w-full bg-emerald-600 hover:bg-emerald-700"
                      disabled={uploadingCsv}
                      data-testid="csv-upload-btn"
                    >
                      {uploadingCsv ? 'Uploading...' : 'Upload CSV'}
                    </Button>
                  </form>
                </div>
              </DialogContent>
            </Dialog>
            
            <Dialog open={dialogOpen} onOpenChange={(open) => {
              setDialogOpen(open);
              if (!open) setEditingInvestment(null);
            }}>
              <DialogTrigger asChild>
                <Button className="bg-emerald-600 hover:bg-emerald-700" data-testid="add-investment-dialog-btn">
                  Add Investment
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>{editingInvestment ? 'Edit Investment' : 'Add New Investment'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="asset_name">Asset Name</Label>
                      <Input
                        id="asset_name"
                        name="asset_name"
                        defaultValue={editingInvestment?.asset_name}
                        placeholder="e.g., Apple Inc."
                        required
                        data-testid="investment-name-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="asset_type">Asset Type</Label>
                      <Select name="asset_type" defaultValue={editingInvestment?.asset_type || ASSET_TYPES[0]} required>
                        <SelectTrigger data-testid="investment-type-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ASSET_TYPES.map(type => (
                            <SelectItem key={type} value={type}>{type}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="quantity">Quantity</Label>
                      <Input
                        id="quantity"
                        name="quantity"
                        type="number"
                        step="0.0001"
                        defaultValue={editingInvestment?.quantity}
                        required
                        data-testid="investment-quantity-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="purchase_price">Purchase Price (per unit)</Label>
                      <Input
                        id="purchase_price"
                        name="purchase_price"
                        type="number"
                        step="0.01"
                        defaultValue={editingInvestment?.purchase_price}
                        required
                        data-testid="investment-purchase-price-input"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="purchase_date">Purchase Date</Label>
                      <Input
                        id="purchase_date"
                        name="purchase_date"
                        type="date"
                        defaultValue={editingInvestment?.purchase_date || new Date().toISOString().split('T')[0]}
                        required
                        data-testid="investment-date-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="current_price">Current Price (per unit)</Label>
                      <Input
                        id="current_price"
                        name="current_price"
                        type="number"
                        step="0.01"
                        defaultValue={editingInvestment?.current_price || editingInvestment?.purchase_price}
                        required
                        data-testid="investment-current-price-input"
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" data-testid="investment-submit-btn">
                    {editingInvestment ? 'Update Investment' : 'Add Investment'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {portfolio && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-gray-600">Total Invested</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-gray-900" data-testid="total-invested">
                  ${portfolio.total_invested.toFixed(2)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-gray-600">Current Value</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-gray-900" data-testid="current-value">
                  ${portfolio.current_value.toFixed(2)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-gray-600">Total Gain/Loss</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${portfolio.total_gain >= 0 ? 'text-emerald-600' : 'text-red-600'}`} data-testid="total-gain">
                  ${portfolio.total_gain.toFixed(2)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-gray-600">ROI</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${portfolio.roi_percentage >= 0 ? 'text-emerald-600' : 'text-red-600'}`} data-testid="roi-percentage">
                  {portfolio.roi_percentage.toFixed(2)}%
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>All Investments</CardTitle>
          </CardHeader>
          <CardContent>
            {investments.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <p className="text-lg">No investments yet</p>
                <p className="text-sm mt-2">Click "Add Investment" or "Import CSV" to get started</p>
              </div>
            ) : (
              <div className="space-y-4">
                {investments.map(investment => {
                  const investedValue = investment.purchase_price * investment.quantity;
                  const currentValue = investment.current_price * investment.quantity;
                  const gain = currentValue - investedValue;
                  const gainPercent = (gain / investedValue) * 100;

                  return (
                    <div
                      key={investment.investment_id}
                      className="p-4 border rounded-lg hover:shadow-md transition-shadow"
                      data-testid={`investment-item-${investment.investment_id}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                              {investment.asset_type}
                            </span>
                            <h3 className="font-semibold text-gray-900 text-lg">{investment.asset_name}</h3>
                          </div>
                          <div className="mt-2 grid grid-cols-4 gap-4 text-sm">
                            <div>
                              <p className="text-gray-500">Quantity</p>
                              <p className="font-medium">{investment.quantity}</p>
                            </div>
                            <div>
                              <p className="text-gray-500">Purchase Price</p>
                              <p className="font-medium">${investment.purchase_price.toFixed(2)}</p>
                            </div>
                            <div>
                              <p className="text-gray-500">Current Price</p>
                              <p className="font-medium">${investment.current_price.toFixed(2)}</p>
                            </div>
                            <div>
                              <p className="text-gray-500">Purchase Date</p>
                              <p className="font-medium">{investment.purchase_date}</p>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <div className="text-right">
                            <p className="text-sm text-gray-500">Current Value</p>
                            <p className="text-xl font-bold text-gray-900">${currentValue.toFixed(2)}</p>
                            <p className={`text-sm font-medium ${gain >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {gain >= 0 ? '+' : ''}{gain.toFixed(2)} ({gainPercent.toFixed(2)}%)
                            </p>
                          </div>
                          <div className="flex flex-col gap-2">
                            <Button
                              onClick={() => openEditDialog(investment)}
                              variant="outline"
                              size="sm"
                              data-testid={`edit-investment-${investment.investment_id}`}
                            >
                              Edit
                            </Button>
                            <Button
                              onClick={() => handleDelete(investment.investment_id)}
                              variant="destructive"
                              size="sm"
                              data-testid={`delete-investment-${investment.investment_id}`}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}