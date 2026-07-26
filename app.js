// ===== STATE =====
let inventory = JSON.parse(localStorage.getItem('gt_inventory') || '[]');
let transactions = JSON.parse(localStorage.getItem('gt_transactions') || '[]');
let editingId = null;

// ===== UTILITIES =====
const fmt = n => '₹' + parseFloat(n || 0).toFixed(2);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => new Date().toISOString().split('T')[0];
const saveInventory = () => localStorage.setItem('gt_inventory', JSON.stringify(inventory));
const saveTxns = () => localStorage.setItem('gt_transactions', JSON.stringify(transactions));

function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error' : '');
  setTimeout(() => t.className = 'toast hidden', 3000);
}

// ===== TABS =====
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'reports') renderReports();
    if (btn.dataset.tab === 'accounting') renderLedger();
  });
});

// ===== INVENTORY CRUD =====
function renderInventory() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const cat = document.getElementById('categoryFilter').value;
  let items = inventory.filter(i =>
    i.name.toLowerCase().includes(search) &&
    (cat === '' || i.category === cat)
  );

  const tbody = document.getElementById('inventoryBody');
  tbody.innerHTML = '';

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#718096;padding:2rem">No items found. Add your first item!</td></tr>';
  } else {
    items.forEach(item => {
      const status = item.qty <= 0 ? ['badge-out', 'Out of Stock']
        : item.qty <= item.threshold ? ['badge-low', 'Low Stock']
        : ['badge-ok', 'In Stock'];
      const expiry = item.expiry ? `<br><small style="color:#718096">${item.expiry}</small>` : '';
      tbody.innerHTML += `
        <tr>
          <td><strong>${item.name}</strong>${expiry}</td>
          <td>${item.category}</td>
          <td>${item.qty} </td>
          <td>${item.unit}</td>
          <td>${fmt(item.buyPrice)}</td>
          <td>${fmt(item.sellPrice)}</td>
          <td><span class="badge ${status[0]}">${status[1]}</span></td>
          <td style="display:flex;gap:0.4rem;flex-wrap:wrap">
            <button class="btn btn-edit" onclick="editItem('${item.id}')">Edit</button>
            <button class="btn btn-danger" onclick="deleteItem('${item.id}')">Delete</button>
          </td>
        </tr>`;
    });
  }

  // Update summary
  document.getElementById('totalItems').textContent = inventory.length;
  document.getElementById('lowStockCount').textContent = inventory.filter(i => i.qty > 0 && i.qty <= i.threshold).length;
  const val = inventory.reduce((s, i) => s + i.qty * i.buyPrice, 0);
  document.getElementById('totalValue').textContent = fmt(val);
}

document.getElementById('openAddModal').addEventListener('click', () => {
  editingId = null;
  document.getElementById('modalTitle').textContent = 'Add New Item';
  document.getElementById('itemForm').reset();
  document.getElementById('itemThreshold').value = 5;
  document.getElementById('itemModal').classList.remove('hidden');
});

document.getElementById('itemForm').addEventListener('submit', e => {
  e.preventDefault();
  const item = {
    id: editingId || uid(),
    name: document.getElementById('itemName').value.trim(),
    category: document.getElementById('itemCategory').value,
    qty: parseFloat(document.getElementById('itemQty').value),
    unit: document.getElementById('itemUnit').value,
    buyPrice: parseFloat(document.getElementById('itemBuyPrice').value),
    sellPrice: parseFloat(document.getElementById('itemSellPrice').value),
    threshold: parseFloat(document.getElementById('itemThreshold').value) || 5,
    expiry: document.getElementById('itemExpiry').value
  };

  if (editingId) {
    const idx = inventory.findIndex(i => i.id === editingId);
    inventory[idx] = item;
    showToast('Item updated successfully');
  } else {
    inventory.push(item);
    showToast('Item added successfully');
  }
  saveInventory();
  closeModal('itemModal');
  renderInventory();
  populateTxnItems();
});

function editItem(id) {
  const item = inventory.find(i => i.id === id);
  if (!item) return;
  editingId = id;
  document.getElementById('modalTitle').textContent = 'Edit Item';
  document.getElementById('itemName').value = item.name;
  document.getElementById('itemCategory').value = item.category;
  document.getElementById('itemQty').value = item.qty;
  document.getElementById('itemUnit').value = item.unit;
  document.getElementById('itemBuyPrice').value = item.buyPrice;
  document.getElementById('itemSellPrice').value = item.sellPrice;
  document.getElementById('itemThreshold').value = item.threshold;
  document.getElementById('itemExpiry').value = item.expiry || '';
  document.getElementById('itemModal').classList.remove('hidden');
}

function deleteItem(id) {
  if (!confirm('Delete this item? This cannot be undone.')) return;
  inventory = inventory.filter(i => i.id !== id);
  saveInventory();
  renderInventory();
  populateTxnItems();
  showToast('Item deleted');
}

document.getElementById('searchInput').addEventListener('input', renderInventory);
document.getElementById('categoryFilter').addEventListener('change', renderInventory);

// ===== ACCOUNTING =====
function populateTxnItems() {
  const sel = document.getElementById('txnItem');
  sel.innerHTML = '<option value="">-- Select Item --</option>';
  inventory.forEach(i => {
    sel.innerHTML += `<option value="${i.id}">${i.name}</option>`;
  });
}

document.getElementById('openTxnModal').addEventListener('click', () => {
  document.getElementById('txnForm').reset();
  populateTxnItems();
  document.getElementById('txnModal').classList.remove('hidden');
});

document.getElementById('txnForm').addEventListener('submit', e => {
  e.preventDefault();
  const type = document.getElementById('txnType').value;
  const itemId = document.getElementById('txnItem').value;
  const qty = parseFloat(document.getElementById('txnQty').value) || 0;
  const amount = parseFloat(document.getElementById('txnAmount').value);
  const note = document.getElementById('txnNote').value.trim();

  const item = inventory.find(i => i.id === itemId);

  // Adjust inventory qty
  if (item && qty > 0) {
    if (type === 'sale') {
      if (item.qty < qty) { showToast('Not enough stock!', true); return; }
      item.qty -= qty;
    } else if (type === 'purchase') {
      item.qty += qty;
    }
    saveInventory();
    renderInventory();
  }

  const txn = {
    id: uid(),
    date: today(),
    type,
    itemId,
    itemName: item ? item.name : '—',
    qty,
    amount,
    note
  };
  transactions.push(txn);
  saveTxns();
  closeModal('txnModal');
  renderLedger();
  showToast('Transaction recorded');
});

function renderLedger() {
  const tbody = document.getElementById('ledgerBody');
  tbody.innerHTML = '';

  const sorted = [...transactions].reverse();
  if (sorted.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#718096;padding:2rem">No transactions yet.</td></tr>';
  } else {
    sorted.forEach(t => {
      const typeLabel = t.type === 'sale' ? '<span style="color:#2d7d46;font-weight:700">Sale</span>'
        : t.type === 'purchase' ? '<span style="color:#3182ce;font-weight:700">Purchase</span>'
        : '<span style="color:#e53e3e;font-weight:700">Expense</span>';
      tbody.innerHTML += `
        <tr>
          <td>${t.date}</td>
          <td>${typeLabel}</td>
          <td>${t.itemName}</td>
          <td>${t.qty || '—'}</td>
          <td>${fmt(t.amount)}</td>
          <td>${t.note || '—'}</td>
          <td><button class="btn btn-danger" onclick="deleteTxn('${t.id}')">✕</button></td>
        </tr>`;
    });
  }

  // Summary
  const sales = transactions.filter(t => t.type === 'sale').reduce((s, t) => s + t.amount, 0);
  const purchases = transactions.filter(t => t.type === 'purchase').reduce((s, t) => s + t.amount, 0);
  const expenses = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  document.getElementById('totalSales').textContent = fmt(sales);
  document.getElementById('totalPurchases').textContent = fmt(purchases + expenses);
  document.getElementById('netProfit').textContent = fmt(sales - purchases - expenses);
  const np = sales - purchases - expenses;
  document.getElementById('netProfit').style.color = np >= 0 ? '#2d7d46' : '#e53e3e';
}

function deleteTxn(id) {
  if (!confirm('Remove this transaction?')) return;
  transactions = transactions.filter(t => t.id !== id);
  saveTxns();
  renderLedger();
  showToast('Transaction removed');
}

// ===== REPORTS =====
function renderReports() {
  // Top selling
  const salesMap = {};
  transactions.filter(t => t.type === 'sale').forEach(t => {
    if (t.itemId) salesMap[t.itemName] = (salesMap[t.itemName] || 0) + t.amount;
  });
  const topSelling = Object.entries(salesMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const tsEl = document.getElementById('topSelling');
  tsEl.innerHTML = topSelling.length
    ? topSelling.map(([name, amt]) => `<li><span>${name}</span><strong>${fmt(amt)}</strong></li>`).join('')
    : '<li><span style="color:#718096">No sales recorded yet</span></li>';

  // Low stock
  const lowItems = inventory.filter(i => i.qty <= i.threshold);
  document.getElementById('lowStockList').innerHTML = lowItems.length
    ? lowItems.map(i => `<li><span>${i.name}</span><span class="badge ${i.qty <= 0 ? 'badge-out' : 'badge-low'}">${i.qty} ${i.unit}</span></li>`).join('')
    : '<li><span style="color:#2d7d46">✓ All items sufficiently stocked</span></li>';

  // Monthly summary
  const monthMap = {};
  transactions.forEach(t => {
    const m = t.date.slice(0, 7);
    if (!monthMap[m]) monthMap[m] = { sales: 0, purchases: 0 };
    if (t.type === 'sale') monthMap[m].sales += t.amount;
    if (t.type === 'purchase' || t.type === 'expense') monthMap[m].purchases += t.amount;
  });
  const months = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4);
  document.getElementById('monthlySummary').innerHTML = months.length
    ? months.map(([m, d]) => `
        <div class="monthly-row"><span>${m}</span><span>Sales: ${fmt(d.sales)}</span><span style="color:${(d.sales - d.purchases) >= 0 ? '#2d7d46' : '#e53e3e'}">P/L: ${fmt(d.sales - d.purchases)}</span></div>`).join('')
    : '<p style="color:#718096;font-size:0.9rem">No data yet</p>';
}

// ===== EXPORT CSV =====
function exportCSV() {
  let csv = 'Name,Category,Qty,Unit,Buy Price,Sell Price,Threshold,Expiry\n';
  inventory.forEach(i => {
    csv += `"${i.name}","${i.category}",${i.qty},${i.unit},${i.buyPrice},${i.sellPrice},${i.threshold},${i.expiry || ''}\n`;
  });
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'grocery-inventory-' + today() + '.csv';
  a.click();
  showToast('CSV exported!');
}

// ===== MODAL HELPER =====
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
  editingId = null;
}

// Close modal on backdrop click
document.querySelectorAll('.modal').forEach(m => {
  m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); });
});

// ===== INIT =====
renderInventory();
renderLedger();
populateTxnItems();
