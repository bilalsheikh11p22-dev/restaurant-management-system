import React, { useState, useEffect } from 'react';
import { Package, AlertTriangle, RefreshCw, FileText, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';

export const InventoryPanel = () => {
  const { socket } = useSocket();
  const [ingredients, setIngredients] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [activeTab, setActiveTab] = useState('stock'); // stock, ledger, recipes

  // Modals
  const [showWastageModal, setShowWastageModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [selectedIngredientId, setSelectedIngredientId] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');

  const token = localStorage.getItem('rms_token');
  const headers = { Authorization: `Bearer ${token}` };

  const fetchData = () => {
    fetch('/api/v1/inventory/ingredients', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setIngredients(data.ingredients);
          if (data.ingredients.length > 0 && !selectedIngredientId) {
            setSelectedIngredientId(data.ingredients[0]._id);
          }
        }
      });

    fetch('/api/v1/inventory/ledger', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setLedger(data.ledger);
      });

    fetch('/api/v1/inventory/recipes', { headers })
      .then(res => res.json())
      .then(data => {
        if (data.success) setRecipes(data.recipes);
      });
  };

  useEffect(() => {
    fetchData();

    if (socket) {
      socket.on('inventory:low-stock', () => fetchData());
      socket.on('order:new', () => fetchData());
      socket.on('order:updated', () => fetchData());
    }

    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, [socket]);

  const handleRecordWastage = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/inventory/wastage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ingredientId: selectedIngredientId,
          quantity: qtyInput,
          reason: reasonInput || 'Spoilage/Waste'
        })
      });
      const data = await res.json();
      if (data.success) {
        setShowWastageModal(false);
        setQtyInput('');
        setReasonInput('');
        fetchData();
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRecordAdjustment = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/inventory/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ingredientId: selectedIngredientId,
          quantityDelta: qtyInput,
          reason: reasonInput || 'Reconciliation'
        })
      });
      const data = await res.json();
      if (data.success) {
        setShowAdjustModal(false);
        setQtyInput('');
        setReasonInput('');
        fetchData();
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Package className="w-6 h-6 text-brand-500" />
            Inventory & Recipe Control
          </h1>
          <p className="text-xs text-slate-400 mt-1">Automatic recipe BOM stock deduction, immutable ledger & wastage logs</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex bg-slate-800 p-1 rounded-xl text-xs font-bold border border-slate-700">
            <button
              onClick={() => setActiveTab('stock')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                activeTab === 'stock' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Raw Ingredients ({ingredients.length})
            </button>
            <button
              onClick={() => setActiveTab('ledger')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                activeTab === 'ledger' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Stock Ledger History
            </button>
            <button
              onClick={() => setActiveTab('recipes')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                activeTab === 'recipes' ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Recipe BOMs ({recipes.length})
            </button>
          </div>

          <button
            onClick={() => setShowWastageModal(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-400 border border-slate-700 text-xs font-bold"
          >
            Log Wastage
          </button>
          <button
            onClick={() => setShowAdjustModal(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 text-xs font-bold"
          >
            Adjust Stock
          </button>
        </div>
      </div>

      {/* Tab 1: Raw Ingredients */}
      {activeTab === 'stock' && (
        <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">
            Current Stock Balances & Reorder Thresholds
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ingredients.map(ing => {
              const isLow = ing.currentQty <= ing.reorderLevel;
              const isOut = ing.currentQty === 0;

              return (
                <div
                  key={ing._id}
                  className={`p-4 rounded-2xl border flex flex-col justify-between transition-all ${
                    isOut
                      ? 'bg-rose-950/30 border-rose-600/70'
                      : isLow
                      ? 'bg-amber-950/30 border-amber-500/60'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-white text-sm">{ing.name}</h4>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        isOut ? 'bg-rose-500/20 text-rose-400' : isLow ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'
                      }`}>
                        {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'Optimal'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-2xl font-black text-white">{ing.currentQty}</span>
                      <span className="text-xs font-bold text-slate-400">{ing.unit}</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                    <span>Reorder at: {ing.reorderLevel} {ing.unit}</span>
                    <span>Cost: Rs. {ing.unitCost}/{ing.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Stock Ledger (Immutable History) */}
      {activeTab === 'ledger' && (
        <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-400" />
            Immutable Stock Movements Ledger
          </h2>
          <p className="text-xs text-slate-400">
            Every order sale consumption, purchase intake, manual adjustment, wastage, and cancellation reversal is permanently auditable.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 uppercase font-bold text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Ingredient</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4">Change Delta</th>
                  <th className="py-3 px-4">Reference / Reason</th>
                  <th className="py-3 px-4 text-right">Created By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {ledger.map(entry => {
                  const isPositive = entry.quantityDelta > 0;
                  return (
                    <tr key={entry._id} className="hover:bg-slate-800/50">
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                      </td>
                      <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                        {entry.ingredientId?.name || 'Raw Ingredient'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
                          {entry.movementType.replace('_', ' ')}
                        </span>
                      </td>
                      <td className={`py-3 px-4 font-extrabold whitespace-nowrap ${
                        isPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {isPositive ? `+${entry.quantityDelta}` : entry.quantityDelta} {entry.ingredientId?.unit}
                      </td>
                      <td className="py-3 px-4 text-slate-300 max-w-sm truncate">
                        {entry.reason}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-400 whitespace-nowrap">
                        {entry.createdBy}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Recipe Bill of Materials */}
      {activeTab === 'recipes' && (
        <div className="bg-slate-850 rounded-3xl p-6 border border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">
            Menu Item Recipes (Bill of Materials)
          </h2>
          <p className="text-xs text-slate-400">
            Whenever a customer confirms an order, these exact ingredient quantities are atomically deducted from stock.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {recipes.map(rcp => (
              <div key={rcp._id} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <h3 className="font-bold text-white text-sm">{rcp.name || rcp.menuItemId?.name}</h3>
                  <span className="text-[10px] text-brand-400 font-bold uppercase">Recipe v{rcp.version}</span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-300">
                  {rcp.ingredients.map((ing, i) => (
                    <div key={i} className="flex justify-between items-center py-1">
                      <span>• {ing.ingredientId?.name || 'Ingredient'}</span>
                      <span className="font-bold text-white">{ing.quantity} {ing.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Log Wastage Modal */}
      {showWastageModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-white space-y-4">
            <h3 className="font-bold text-sm text-rose-400 uppercase tracking-wider">Record Food Wastage</h3>
            <form onSubmit={handleRecordWastage} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-bold">Select Ingredient</label>
                <select
                  value={selectedIngredientId}
                  onChange={(e) => setSelectedIngredientId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white"
                >
                  {ingredients.map(ing => (
                    <option key={ing._id} value={ing._id}>{ing.name} ({ing.unit})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Wasted Quantity</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder="e.g. 500"
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Reason / Details</label>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="e.g. Burned during prep / dropped on floor"
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowWastageModal(false)} className="px-3 py-1.5 rounded-xl bg-slate-800">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-rose-600 font-bold text-white">Log Spoilage</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-white space-y-4">
            <h3 className="font-bold text-sm text-emerald-400 uppercase tracking-wider">Manual Stock Adjustment</h3>
            <form onSubmit={handleRecordAdjustment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-bold">Select Ingredient</label>
                <select
                  value={selectedIngredientId}
                  onChange={(e) => setSelectedIngredientId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white"
                >
                  {ingredients.map(ing => (
                    <option key={ing._id} value={ing._id}>{ing.name} ({ing.unit})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Quantity Delta (+/-)</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder="e.g. +2000 or -500"
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Adjustment Reason</label>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="e.g. Weekly physical audit discrepancy"
                  className="w-full p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdjustModal(false)} className="px-3 py-1.5 rounded-xl bg-slate-800">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-emerald-600 font-bold text-white">Save Adjustment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
