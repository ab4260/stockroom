const productsStorageKey = "inventoryProducts";
const draftStorageKey = "inventoryProductDraft";
const inputIds = ["productName", "sellingPrice", "productCost", "shippingCost", "stockQuantity"];
let products = JSON.parse(localStorage.getItem(productsStorageKey) || "[]");
const saveBtn = document.getElementById("addProductBtn");
const cancelBtn = document.getElementById("cancelEditBtn");
let editingProduct = null;
const menu = document.getElementById("menu");
document.getElementById("settings").addEventListener("click", () => menu.showModal());
document.getElementById("close").addEventListener("click", () => menu.close());

const theme = document.getElementById("theme");
theme.value = document.documentElement.dataset.theme || "light";
theme.addEventListener("change", () => {
    document.documentElement.dataset.theme = theme.value;
    localStorage.setItem("inventoryTheme", theme.value);
});

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function setEditingProduct(product) {
    editingProduct = product;
    document.getElementById("editorTitle").textContent = product ? "Edit product" : "New product";
    const values = product ?? JSON.parse(localStorage.getItem(draftStorageKey) || "{}");
    for (const id of inputIds) {
        document.getElementById(id).value = values[id] ?? "";
    }
    saveBtn.textContent = product ? "Save Changes" : "Add Product";
    cancelBtn.hidden = !product;
}

setEditingProduct(null);
cancelBtn.addEventListener("click", () => setEditingProduct(null));

for (const inputId of inputIds) {
    document.getElementById(inputId).addEventListener("input", function() {
        if (editingProduct) return;
        const draft = {};
        for (let id of inputIds) {
            draft[id] = document.getElementById(id).value;
        }
        localStorage.setItem(draftStorageKey, JSON.stringify(draft));
    });
}

document.getElementById("clearAllBtn").addEventListener("click", function() {
    for (const id of inputIds) {
        document.getElementById(id).value = "";
    }
    if (!editingProduct) localStorage.removeItem(draftStorageKey);
});

saveBtn.addEventListener("click", function() {
    let productName = document.getElementById("productName").value;
    let sellingPrice = Number(document.getElementById("sellingPrice").value);
    let productCost = Number(document.getElementById("productCost").value);
    const shipping = document.getElementById("shippingCost");
    if (!shipping.reportValidity()) return;
    const shippingCost = Number(shipping.value);
    let stockQuantity = Number(document.getElementById("stockQuantity").value);

    if (productName.trim() === "") {
        alert("Please enter a product name!");
        return;
    }

    if(!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
        alert("Please enter a valid selling price!");
        return;
    }
    
    if(document.getElementById("productCost").value === "" || !Number.isFinite(productCost) || productCost < 0) {
        alert("Please enter a valid product cost!");
        return;
    }

    if(document.getElementById("stockQuantity").value === "" || !Number.isInteger(stockQuantity) || stockQuantity < 0) {
        alert("Please enter a valid stock amount!")
        return;
    }


    let product = {
        productName: productName,
        sellingPrice: sellingPrice,
        productCost, shippingCost,
        stockQuantity: stockQuantity
    };

    if (editingProduct) {
        Object.assign(editingProduct, product);
        setEditingProduct(null);
    } else {
        product.id = crypto.randomUUID();
        products.push(product);
    }
    localStorage.setItem(productsStorageKey, JSON.stringify(products));

    renderProducts();
});

function renderProducts() {
    refreshSaleProducts();
    document.getElementById("count").textContent = products.length;
    document.getElementById("units").textContent = products.reduce(
        (sum, item) => sum + item.stockQuantity, 0
    ).toLocaleString();
    document.getElementById("cost").textContent = currency.format(products.reduce(
        (sum, item) => sum + item.productCost * item.stockQuantity, 0
    ));
    document.getElementById("empty").hidden = products.length > 0;
    const productList = document.getElementById("productList");
    productList.textContent = "";
    for (const product of products) {
        const productCard = document.createElement("div");
        productCard.className = "row";
        const values = [product.productName, currency.format(product.sellingPrice),
            currency.format(product.productCost), currency.format(product.shippingCost ?? 0), product.stockQuantity];
        for (const value of values) {
            const cell = document.createElement("div");
            cell.textContent = value;
            productCard.appendChild(cell);
        }
        const actions = document.createElement("div");
        actions.className = "actions";
        const editBtn = document.createElement("button");
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", function() {
            setEditingProduct(product);
            document.getElementById("productName").focus();
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "Delete";

        deleteBtn.addEventListener("click", function() { 
            if (editingProduct === product) setEditingProduct(null);
            const index = products.indexOf(product);
            products.splice(index, 1);
            localStorage.setItem(productsStorageKey, JSON.stringify(products));
            renderProducts();
        });

        actions.append(editBtn, deleteBtn);
        productCard.appendChild(actions);
        productList.appendChild(productCard);
    }
}


const suppliesKey = "inventorySupplies";
const supplies = JSON.parse(localStorage.getItem(suppliesKey) || "[]");
// Legacy stock has no recorded purchase cost.
for (const item of supplies) {
    item.type ??= "Other";
    item.unitCents ??= 0;
    item.purchases ??= [];
}
const supplyForm = document.getElementById("supplyForm");
const supplyTab = document.getElementById("supplyTab");
const productTab = document.getElementById("productTab");
const stockList = document.getElementById("stockList");
let showingSupplies = false;

function saveStock(isSupply) {
    try {
        localStorage.setItem(isSupply ? suppliesKey : productsStorageKey,
            JSON.stringify(isSupply ? supplies : products));
        return true;
    } catch {
        alert("Unable to save stock. Check browser storage.");
        return false;
    }
}

function stockRow(item, isSupply) {
    const row = document.getElementById("stockTemplate").content.firstElementChild.cloneNode(true);
    const name = isSupply ? item.name : item.productName;
    row.querySelector("h3").textContent = name;
    const custom = row.querySelector("input");
    custom.setAttribute("aria-label", "Stock change for " + name);
    const steps = row.querySelector(".steps");

    function updateRow() {
        row.querySelector("output").textContent = item.stockQuantity.toLocaleString() + " in stock";
        for (const button of steps.children) {
            button.disabled = item.stockQuantity + Number(button.value) < 0;
        }
    }

    function adjust(delta) {
        const next = item.stockQuantity + delta;
        if (!Number.isSafeInteger(next) || next < 0 || !delta) {
            alert("Enter a nonzero whole number that keeps stock at zero or above.");
            return false;
        }
        const previous = item.stockQuantity;
        item.stockQuantity = next;
        if (isSupply && delta > 0) recordPurchase(item, delta);
        if (!saveStock(isSupply)) {
            if (isSupply && delta > 0) item.purchases.pop();
            item.stockQuantity = previous;
            return false;
        }
        if (!isSupply) {
            if (editingProduct === item) document.getElementById("stockQuantity").value = next;
            renderProducts();
        }
        updateRow();
        return true;
    }

    for (const delta of [-25, -10, -5, -1, 1, 5, 10, 25]) {
        const button = document.createElement("button");
        button.value = delta;
        button.textContent = delta > 0 ? "+" + delta : String(delta);
        button.setAttribute("aria-label", button.textContent + " for " + name);
        button.onclick = () => adjust(delta);
        steps.append(button);
    }
    row.querySelector("form").onsubmit = event => {
        event.preventDefault();
        if (adjust(Number(custom.value))) custom.value = "";
    };
    if (isSupply) {
        const details = document.createElement("small");
        details.textContent = item.type + " · " + currency.format(item.unitCents / 100) + " each";
        row.querySelector(".stockIdentity").append(details);
    }
    updateRow();
    return row;
}

function renderStock() {
    const items = showingSupplies ? supplies.filter(item => !item.archived) : products;
    productTab.setAttribute("aria-pressed", !showingSupplies);
    supplyTab.setAttribute("aria-pressed", showingSupplies);
    document.getElementById("supplyHint").hidden = !showingSupplies;
    document.getElementById("stockTitle").textContent = showingSupplies ? "Supply stock" : "Product stock";
    stockList.replaceChildren();
    if (!items.length) stockList.textContent = showingSupplies
        ? "Add a supply on the Supplies page to start tracking it." : "Create a product on the Products page to adjust its stock.";
    for (const item of items) stockList.append(stockRow(item, showingSupplies));
}

productTab.onclick = () => { showingSupplies = false; renderStock(); };
supplyTab.onclick = () => { showingSupplies = true; renderStock(); };
const supplyName = document.getElementById("supplyName");
const supplyType = document.getElementById("supplyType");
const supplyCost = document.getElementById("supplyCost");
const supplyQty = document.getElementById("supplyQty");
const cancelSupply = document.getElementById("cancelSupply");
let editingSupply = null;

function recordPurchase(item, quantity, time = todayTime()) {
    if (quantity <= 0) return;
    item.purchases.push({
        date: new Date(time).toISOString().slice(0, 10),
        quantity, unitCents: item.unitCents
    });
}

function editSupply(item) {
    editingSupply = item;
    supplyForm.reset();
    supplyQty.disabled = Boolean(item);
    document.getElementById("startingQty").hidden = Boolean(item);
    document.getElementById("supplyTitle").textContent = item ? "Edit supply" : "New supply";
    document.getElementById("saveSupply").textContent = item ? "Save changes" : "Add supply";
    cancelSupply.hidden = !item;
    if (item) {
        supplyName.value = item.name;
        supplyType.value = item.type;
        supplyCost.value = (item.unitCents / 100).toFixed(2);
        supplyName.focus();
    }
}

function renderSupplies() {
    const list = document.getElementById("supplyList");
    list.replaceChildren();
    for (const item of supplies) {
        if (item.archived) continue;
        const row = document.createElement("div");
        row.className = "supplyRow";
        const identity = document.createElement("div");
        const name = document.createElement("h3");
        name.textContent = item.name;
        const type = document.createElement("small");
        type.textContent = item.type;
        identity.append(name, type);
        const price = document.createElement("div");
        price.textContent = currency.format(item.unitCents / 100) + " each";
        const stock = document.createElement("div");
        stock.textContent = item.stockQuantity.toLocaleString() + " in stock";
        const actions = document.createElement("div");
        actions.className = "actions";
        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.onclick = () => editSupply(item);
        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.onclick = () => {
            if (!confirm("Remove " + item.name + " from stock? Past purchases will still count toward expenses.")) return;
            item.archived = true;
            if (!saveStock(true)) {
                item.archived = false;
                return;
            }
            if (editingSupply === item) editSupply(null);
            renderSupplies();
        };
        actions.append(edit, remove);
        row.append(identity, price, stock, actions);
        list.append(row);
    }
    if (!list.childElementCount) list.textContent = "No supplies yet.";
}

document.getElementById("manageSupplyStock").onclick = () => { showingSupplies = true; };
cancelSupply.onclick = () => editSupply(null);
supplyForm.onsubmit = event => {
    event.preventDefault();
    const name = supplyName.value.trim();
    const type = supplyType.value.trim();
    const unitCents = Math.round(supplyCost.valueAsNumber * 100);
    const stockQuantity = supplyQty.valueAsNumber;
    if (!name || !type) return alert("Enter an item name and supply type.");
    if (!Number.isSafeInteger(unitCents) || !Number.isSafeInteger(stockQuantity)) return alert("Check the cost and quantity.");
    const index = editingSupply ? supplies.indexOf(editingSupply) : supplies.length;
    const item = { ...editingSupply, name, type, unitCents };
    if (!editingSupply) {
        item.stockQuantity = stockQuantity;
        item.purchases = [];
        recordPurchase(item, stockQuantity);
    }
    supplies[index] = item;
    if (!saveStock(true)) {
        if (editingSupply) supplies[index] = editingSupply;
        else supplies.pop();
        return;
    }
    editSupply(null);
    renderSupplies();
};

const navigation = document.getElementById("navigation");
const pageLinks = navigation.querySelectorAll("a");

function showPage() {
    const current = Array.from(pageLinks).find(link => link.hash === location.hash) || pageLinks[0];
    for (const page of document.querySelectorAll("[data-page]")) {
        page.hidden = page.dataset.page !== current.hash.slice(1);
    }
    for (const link of pageLinks) {
        if (link === current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    const graph = document.getElementById("performance");
    filterMenu.open = false;
    if (current.hash === "#overview") {
        document.querySelector('[data-page="overview"]').append(graph);
        refreshFilters();
    } else if (current.hash === "#supplies") {
        renderSupplies();
    } else if (current.hash === "#stock") {
        renderStock();
    } else if (current.hash === "#sales") {
        document.getElementById("history").before(graph);
        updateSaleDate();
        renderSales();
    }
    document.title = current.textContent + " | Stockroom";
}

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && navigation.open && !menu.open) {
        navigation.open = false;
        navigation.querySelector("summary").focus();
    }
});

const salesKey = "inventorySales";
const sales = JSON.parse(localStorage.getItem(salesKey) || "[]");
const saleProduct = document.getElementById("saleProduct");
const saleDate = document.getElementById("saleDate");
const saleQuantity = document.getElementById("saleQuantity");
const saleStatus = document.getElementById("saleStatus");
let selectedProduct;

function updateSaleDate() {
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (!saleDate.value || saleDate.value === saleDate.max) saleDate.value = today;
    saleDate.max = today;
}

function refreshSaleProducts() {
    saleProduct.replaceChildren();
    products.forEach((item, index) => {
        const option = new Option(item.productName + " · " + item.stockQuantity + " in stock", index);
        option.disabled = item.stockQuantity === 0;
        saleProduct.add(option);
    });
    if (!products.length) saleProduct.add(new Option("No products yet", ""));
    if (selectedProduct?.stockQuantity && products.includes(selectedProduct)) {
        saleProduct.selectedIndex = products.indexOf(selectedProduct);
    } else {
        saleProduct.selectedIndex = Math.max(0, products.findIndex(item => item.stockQuantity > 0));
    }
    updateSaleDetails();
}

function updateSaleDetails() {
    selectedProduct = products[saleProduct.selectedIndex];
    saleStatus.textContent = "";
    saleQuantity.max = selectedProduct?.stockQuantity || 0;
    document.getElementById("recordSale").disabled = !selectedProduct?.stockQuantity;
    document.getElementById("saleHint").textContent = selectedProduct?.stockQuantity
        ? currency.format(selectedProduct.sellingPrice) + " selling price · " +
          currency.format(selectedProduct.productCost) + " cost + " +
          currency.format(selectedProduct.shippingCost ?? 0) + " shipping per unit · Recording a sale reduces stock."
        : "Add or restock a product on the Products page to record a sale.";
}

saleProduct.addEventListener("change", updateSaleDetails);
document.getElementById("saleForm").addEventListener("input", () => saleStatus.textContent = "");
document.getElementById("saleForm").addEventListener("submit", event => {
    event.preventDefault();
    const item = selectedProduct;
    const quantity = saleQuantity.valueAsNumber;
    if (!item || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > item.stockQuantity) return;
    const sale = {
        date: saleDate.value, productId: item.id, quantity, productName: item.productName,
        sellingPrice: item.sellingPrice, productCost: item.productCost, shippingCost: item.shippingCost ?? 0
    };
    if (!commitSale(null, sale)) return;
    saleQuantity.value = 1;
    saleStatus.textContent = "Recorded " + quantity + " × " + item.productName + " on " + sale.date + ".";
});

// Reverse the original stock movement before applying the corrected sale.
function commitSale(original, replacement) {
    const index = original ? sales.indexOf(original) : sales.length;
    if (index < 0) return false;
    const changes = new Map();
    for (const [sale, sign] of [[original, 1], [replacement, -1]]) {
        if (!sale) continue;
        const item = products.find(product => product.id === sale.productId);
        if (item) changes.set(item, (changes.get(item) || 0) + sign * sale.quantity);
    }
    for (const [item, delta] of changes) {
        if (!Number.isSafeInteger(item.stockQuantity + delta) || item.stockQuantity + delta < 0) {
            alert("Check the available stock for " + item.productName + ".");
            return false;
        }
    }

    const updated = sales.slice();
    if (replacement) updated[index] = replacement;
    else updated.splice(index, 1);
    const inventory = products.map(item => ({
        ...item, stockQuantity: item.stockQuantity + (changes.get(item) || 0)
    }));
    try {
        const previous = localStorage.getItem(salesKey);
        localStorage.setItem(salesKey, JSON.stringify(updated));
        try {
            localStorage.setItem(productsStorageKey, JSON.stringify(inventory));
        } catch (error) {
            if (previous === null) localStorage.removeItem(salesKey);
            else localStorage.setItem(salesKey, previous);
            throw error;
        }
    } catch {
        alert("Unable to save the sale. Check your browser storage.");
        return false;
    }
    if (replacement) sales[index] = replacement;
    else sales.splice(index, 1);
    for (const [item, delta] of changes) {
        item.stockQuantity += delta;
        if (editingProduct === item && delta) {
            const stock = document.getElementById("stockQuantity");
            if (stock.value !== "") stock.value = Math.max(0, stock.valueAsNumber + delta);
        }
    }
    renderProducts();
    renderSales();
    return true;
}

const saleEditor = document.getElementById("saleEditor");
const editFields = document.getElementById("editSaleForm").elements;
let editingSale;

function loadSalePricing() {
    const id = editFields.product.value;
    const item = products.find(product => product.id === id);
    const same = id === editingSale.productId;
    const pricing = same ? editingSale : item;
    editFields.price.value = pricing.sellingPrice;
    editFields.cost.value = pricing.productCost;
    editFields.shipping.value = pricing.shippingCost ?? 0;
    const hint = document.getElementById("editStockHint");
    if (item) {
        const available = item.stockQuantity + (same ? editingSale.quantity : 0);
        editFields.quantity.max = available;
        hint.textContent = "Up to " + available.toLocaleString() + " units available after reversing the original sale.";
    } else {
        editFields.quantity.removeAttribute("max");
        hint.textContent = "This product is no longer in inventory. Changes only affect sales history and totals.";
    }
}

function openSaleEditor(sale) {
    editingSale = sale;
    editFields.product.replaceChildren(new Option(sale.productName + " (original)", sale.productId));
    for (const item of products) {
        if (item.id === sale.productId) continue;
        const option = new Option(item.productName + " · " + item.stockQuantity + " in stock", item.id);
        option.disabled = !item.stockQuantity;
        editFields.product.add(option);
    }
    editFields.date.max = new Date(todayTime()).toISOString().slice(0, 10);
    editFields.date.value = sale.date;
    editFields.quantity.value = sale.quantity;
    loadSalePricing();
    saleEditor.showModal();
}

editFields.product.onchange = loadSalePricing;
document.getElementById("cancelSale").onclick = () => saleEditor.close();
document.getElementById("editSaleForm").onsubmit = event => {
    event.preventDefault();
    const productId = editFields.product.value;
    const quantity = editFields.quantity.valueAsNumber;
    if (!Number.isSafeInteger(quantity)) return alert("Enter a valid whole quantity.");
    const replacement = {
        ...editingSale, productId, quantity, date: editFields.date.value,
        productName: productId === editingSale.productId ? editingSale.productName :
            products.find(item => item.id === productId).productName,
        sellingPrice: editFields.price.valueAsNumber,
        productCost: editFields.cost.valueAsNumber,
        shippingCost: editFields.shipping.valueAsNumber
    };
    if (commitSale(editingSale, replacement)) saleEditor.close();
};

function saleActions(sale) {
    const actions = document.createElement("div");
    actions.className = "actions";
    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.onclick = () => openSaleEditor(sale);
    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.onclick = () => {
        const item = products.find(product => product.id === sale.productId);
        const message = item ? "This returns the units to " + item.productName + " stock."
            : "This product is no longer in inventory, so stock will not change.";
        if (confirm("Delete " + sale.quantity + " × " + sale.productName + " sold on " + sale.date + "? " + message)) {
            commitSale(sale, null);
        }
    };
    actions.append(edit, remove);
    return actions;
}

function salesRow(parent, ...values) {
    const row = document.createElement("div");
    row.className = "salesGrid";
    for (const value of values) {
        const cell = document.createElement("div");
        cell.textContent = value;
        row.append(cell);
    }
    parent.append(row);
    return row;
}

const expensesKey = "inventoryExpenses";
const expenses = JSON.parse(localStorage.getItem(expensesKey) || "[]");
const expenseForm = document.getElementById("expenseForm");
const expenseName = document.getElementById("expenseName");
const expenseAmount = document.getElementById("expenseAmount");
const expenseStart = document.getElementById("expenseStart");
const expenseEnd = document.getElementById("expenseEnd");
const cancelExpense = document.getElementById("cancelExpense");
const saveExpense = document.getElementById("saveExpense");
let editingExpense = null;

function currentMonth() {
    const date = new Date();
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

function monthIndex(value) {
    const [year, month] = value.split("-").map(Number);
    return year * 12 + month - 1;
}

function resetExpenseForm() {
    editingExpense = null;
    expenseForm.reset();
    expenseStart.value = currentMonth();
    cancelExpense.hidden = true;
    saveExpense.textContent = "Add Expense";
}

function renderExpenses() {
    const list = document.getElementById("expenseList");
    list.replaceChildren();
    for (const expense of expenses) {
        const row = salesRow(list, expense.name, currency.format(expense.cents / 100) + " / month",
            expense.start + " – " + (expense.end || "ongoing"));
        row.className = "row";
        const actions = document.createElement("div");
        actions.className = "actions";
        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.onclick = () => {
            editingExpense = expense;
            expenseName.value = expense.name;
            expenseAmount.value = expense.cents / 100;
            expenseStart.value = expense.start;
            expenseEnd.value = expense.end;
            cancelExpense.hidden = false;
            saveExpense.textContent = "Save Expense";
            expenseName.focus();
        };
        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.onclick = () => {
            if (!confirm("Delete this expense from all months? To keep past charges, edit its last month instead.")) return;
            expenses.splice(expenses.indexOf(expense), 1);
            if (editingExpense === expense) resetExpenseForm();
            localStorage.setItem(expensesKey, JSON.stringify(expenses));
            renderExpenses();
            renderSales();
        };
        actions.append(edit, remove);
        row.append(actions);
    }
}

cancelExpense.onclick = resetExpenseForm;
expenseForm.onsubmit = event => {
    event.preventDefault();
    const name = expenseName.value.trim();
    const start = expenseStart.value;
    const end = expenseEnd.value;
    const cents = Math.round(expenseAmount.valueAsNumber * 100);
    if (!name) return alert("Enter an expense name.");
    if (!Number.isSafeInteger(cents)) return alert("Enter a valid monthly amount.");
    if (end && monthIndex(end) < monthIndex(start)) return alert("The last month cannot precede the start month.");
    const expense = { name, cents, start, end };
    if (editingExpense) Object.assign(editingExpense, expense);
    else expenses.push(expense);
    localStorage.setItem(expensesKey, JSON.stringify(expenses));
    resetExpenseForm();
    renderExpenses();
    renderSales();
};

// Older records only carry a name. Keep ambiguous matches in a separate group.
if (products.some(item => !item.id)) {
    for (const item of products) item.id ??= crypto.randomUUID();
    localStorage.setItem(productsStorageKey, JSON.stringify(products));
}
if (sales.some(sale => !sale.productId)) {
    for (const sale of sales) {
        if (sale.productId) continue;
        const matches = products.filter(item => item.productName === sale.productName);
        sale.productId = matches.length === 1 ? matches[0].id : "history:" + sale.productName;
    }
    localStorage.setItem(salesKey, JSON.stringify(sales));
}

const filters = document.getElementById("productFilters");
const filterMenu = document.getElementById("filterMenu");
const selectedIds = new Set();
let allSelected = true;
const chart = document.getElementById("dailySales");
const metrics = document.querySelectorAll("#metrics button");
let activeMetric = metrics[0];

function formatMetric(key, value) {
    return key === "units" ? value.toLocaleString() : currency.format(value / 100);
}
let graphDays = [];

function refreshFilters() {
    const names = new Map(products.map(item => [item.id, item.productName]));
    for (const sale of sales) {
        if (!names.has(sale.productId)) names.set(sale.productId, sale.productName + " (historical)");
    }
    filters.replaceChildren();
    const seen = new Map();
    for (const [id, name] of names) {
        const number = (seen.get(name) || 0) + 1;
        seen.set(name, number);
        const title = name + (number > 1 ? " (" + number + ")" : "");
        const row = document.createElement("div");
        const label = document.createElement("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = id;
        checkbox.checked = allSelected || selectedIds.has(id);
        label.append(checkbox, title);
        const only = document.createElement("button");
        only.textContent = "Only";
        only.setAttribute("aria-label", "Only " + title);
        only.onclick = () => setSelection(input => input === checkbox);
        row.append(label, only);
        filters.append(row);
    }
    if (!names.size) filters.textContent = "No products yet.";
    updateGraph();
}

function setSelection(matches) {
    for (const input of filters.querySelectorAll("input")) input.checked = matches(input);
    updateGraph();
}

filters.onchange = updateGraph;
document.getElementById("selectAll").onclick = () => setSelection(() => true);
document.getElementById("deselectAll").onclick = () => setSelection(() => false);
document.addEventListener("click", event => {
    if (!filterMenu.contains(event.target)) filterMenu.open = false;
});
filterMenu.addEventListener("keydown", event => {
    if (event.key === "Escape" && filterMenu.open) {
        event.stopPropagation();
        filterMenu.open = false;
        filterMenu.querySelector("summary").focus();
    }
});

function saleProfit(sale) {
    const shipping = Math.round((sale.shippingCost ?? 0) * 100) * sale.quantity;
    const cents = Math.round((sale.sellingPrice - sale.productCost) * sale.quantity * 100) - shipping;
    return { shipping, cents };
}

const graphRange = document.getElementById("graphRange");
const previousPeriod = document.getElementById("previousPeriod");
const nextPeriod = document.getElementById("nextPeriod");
const rangeStart = document.getElementById("rangeStart");
const rangeEnd = document.getElementById("rangeEnd");
const rangeLabel = document.getElementById("rangeLabel");
let anchor;

// Use the local calendar date, then do date-only arithmetic in UTC across DST.
function todayTime() {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function calendarPeriod(mode, time) {
    const date = new Date(time);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    if (mode === "year") return [Date.UTC(year, 0), Date.UTC(year + 1, 0) - dayMs];
    if (mode === "month") return [Date.UTC(year, month), Date.UTC(year, month + 1) - dayMs];
    if (mode === "week") {
        const monday = time - ((date.getUTCDay() + 6) % 7) * dayMs;
        return [monday, monday + 6 * dayMs];
    }
    return [time, time];
}

function graphPeriod() {
    const mode = graphRange.value;
    const custom = mode === "custom";
    const calendar = !custom && mode !== "all";
    previousPeriod.hidden = nextPeriod.hidden = !calendar;
    document.getElementById("customRange").hidden = !custom;
    let start, end;
    if (calendar) {
        [start, end] = calendarPeriod(mode, anchor);
        nextPeriod.disabled = end >= todayTime();
    } else if (custom) {
        start = rangeStart.valueAsNumber;
        end = rangeEnd.valueAsNumber;
    } else {
        for (const sale of sales) {
            const time = Date.parse(sale.date);
            if (start === undefined || time < start) start = time;
            if (end === undefined || time > end) end = time;
        }
    }
    rangeLabel.textContent = !Number.isFinite(start) || !Number.isFinite(end)
        ? (custom ? "Choose both dates." : "")
        : start > end ? "The start date must be on or before the end date."
        : start === end ? graphDate.format(start)
        : graphDate.format(start) + " – " + graphDate.format(end);
    return [start, end];
}

graphRange.onchange = () => {
    anchor = todayTime();
    if (graphRange.value === "custom" && !rangeStart.value && !rangeEnd.value) {
        rangeStart.valueAsNumber = anchor - 29 * dayMs;
        rangeEnd.valueAsNumber = anchor;
    }
    updateGraph();
};
rangeStart.oninput = rangeEnd.oninput = updateGraph;
previousPeriod.onclick = () => {
    anchor = calendarPeriod(graphRange.value, anchor)[0] - dayMs;
    updateGraph();
};
nextPeriod.onclick = () => {
    anchor = calendarPeriod(graphRange.value, anchor)[1] + dayMs;
    updateGraph();
};

function updateGraph() {
    const inputs = filters.querySelectorAll("input");
    selectedIds.clear();
    for (const input of inputs) {
        if (input.checked) selectedIds.add(input.value);
    }
    allSelected = selectedIds.size === inputs.length;
    filterMenu.classList.toggle("filtered", !allSelected);
    document.getElementById("filterCount").textContent = allSelected && inputs.length
        ? "All (" + inputs.length + ")" : selectedIds.size + " of " + inputs.length;
    document.getElementById("selectAll").disabled = allSelected;
    document.getElementById("deselectAll").disabled = !selectedIds.size;
    const [start, end] = graphPeriod();
    const daily = new Map();
    for (const sale of sales) {
        if (!selectedIds.has(sale.productId)) continue;
        const time = Date.parse(sale.date);
        if (!(time >= start && time <= end)) continue;
        const day = daily.get(time) || { time, units: 0, profit: 0, revenue: 0, shipping: 0, cost: 0 };
        const { cents, shipping } = saleProfit(sale);
        day.units += sale.quantity;
        day.profit += cents;
        day.shipping += shipping;
        day.revenue += Math.round(sale.sellingPrice * sale.quantity * 100);
        day.cost += Math.round(sale.productCost * sale.quantity * 100);
        daily.set(time, day);
    }
    for (const button of metrics) {
        const key = button.dataset.key;
        let total = 0;
        for (const day of daily.values()) total += day[key];
        button.querySelector("output").value = formatMetric(key, total);
    }
    // Keep the chosen boundaries visible even when the selected products sold only mid-period.
    if (daily.size) {
        if (!daily.has(start)) daily.set(start, { time: start });
        if (!daily.has(end)) daily.set(end, { time: end });
    }
    graphDays = Array.from(daily.values()).sort((a, b) => a.time - b.time);
    drawGraph();
}

const dayMs = 86400000;
const graphDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
function drawGraph() {
    const label = activeMetric.firstChild.textContent.trim();
    const color = getComputedStyle(activeMetric).getPropertyValue("--series").trim();
    document.getElementById("metricSummary").style.setProperty("--series", color);
    document.getElementById("metricLabel").textContent = label;
    document.getElementById("metricTotal").textContent = activeMetric.querySelector("output").value;
    const width = chart.clientWidth;
    if (!width) return;
    if (!graphDays.length) {
        chart.textContent = !selectedIds.size && filters.querySelector("input")
            ? "Select a product to see its performance."
            : sales.length ? "No sales for this selection." : "Record a sale to see performance.";
        return;
    }
    const key = activeMetric.dataset.key;
    const format = value => formatMetric(key, value);
    const points = [];
    let low = 0, high = 0;
    for (const day of graphDays) {
        // Insert just the edges of empty periods, even across long gaps.
        const previous = points.at(-1);
        if (previous && day.time - previous.time > dayMs) {
            points.push({ time: previous.time + dayMs, value: 0 });
            if (day.time - previous.time > 2 * dayMs) points.push({ time: day.time - dayMs, value: 0 });
        }
        const value = day[key] ?? 0;
        points.push({ time: day.time, value });
        low = Math.min(low, value);
        high = Math.max(high, value);
    }
    const step = Math.max(1, Math.ceil((high - low) / 4));
    low = Math.floor(low / step) * step;
    high = Math.ceil(high / step) * step;
    if (low === high) high = step;
    const left = Math.max(format(low).length, format(high).length) * 8 + 15;
    const first = points[0].time, last = points.at(-1).time;
    const x = time => left + (width - left - 10) * (last === first ? .5 : (time - first) / (last - first));
    const y = value => 16 + 176 * (high - value) / (high - low);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 " + width + " 236");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Daily " + label.toLowerCase());
    function add(tag, attrs, label) {
        const node = document.createElementNS(svg.namespaceURI, tag);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
        if (label) node.textContent = label;
        svg.append(node);
        return node;
    }
    for (let tick = low; tick <= high; tick += step) {
        add("line", { x1: left, x2: width - 10, y1: y(tick), y2: y(tick), stroke: tick ? "var(--line)" : "currentColor", opacity: tick ? 1 : .45 });
        add("text", { x: left - 9, y: y(tick) + 4, "text-anchor": "end" }, format(tick));
    }
    const ticks = Math.min((last - first) / dayMs, Math.max(1, Math.floor((width - left) / 120)));
    for (let i = 0; i <= ticks; i++) {
        const time = first + Math.round((last - first) / dayMs * i / (ticks || 1)) * dayMs;
        add("text", { x: x(time), y: 221, "text-anchor": !ticks ? "middle" : i === 0 ? "start" : i === ticks ? "end" : "middle" }, graphDate.format(time));
    }
    add("polyline", { points: points.map(p => x(p.time) + "," + y(p.value)).join(" "), stroke: color, "stroke-width": 3 });
    for (const p of points) {
        add("circle", { cx: x(p.time), cy: y(p.value), r: points.length > 80 ? 2 : 4, fill: color });
    }

    const values = new Map(points.map(point => [point.time, point.value]));
    const guide = add("line", { y1: 16, y2: 192, stroke: color, "stroke-dasharray": "4 4" });
    const marker = add("circle", { r: 6, fill: color, stroke: "white", "stroke-width": 2 });
    const tooltip = document.createElement("div");
    tooltip.className = "chartTooltip";
    tooltip.setAttribute("role", "tooltip");
    const amount = document.createElement("div");
    const date = document.createElement("small");
    tooltip.append(date, amount);
    chart.replaceChildren(svg, tooltip);

    function hidePoint() {
        tooltip.hidden = true;
        marker.style.display = guide.style.display = "none";
    }
    function showPoint(event) {
        const bounds = svg.getBoundingClientRect();
        const cursor = (event.clientX - bounds.left) * width / bounds.width;
        const fraction = Math.max(0, Math.min(1, (cursor - left) / (width - left - 10)));
        const time = first + Math.round(fraction * (last - first) / dayMs) * dayMs;
        const value = values.get(time) ?? 0;
        const px = x(time), py = y(value);
        guide.setAttribute("x1", px);
        guide.setAttribute("x2", px);
        marker.setAttribute("cx", px);
        marker.setAttribute("cy", py);
        marker.style.display = guide.style.display = "";
        date.textContent = graphDate.format(time);
        amount.textContent = format(value) + " " + (key === "units" && value === 1 ? "unit sold" : label.toLowerCase());
        tooltip.hidden = false;
        const leftEdge = Math.max(0, Math.min(px - tooltip.offsetWidth / 2, width - tooltip.offsetWidth));
        tooltip.style.left = leftEdge + "px";
        tooltip.style.top = py - 12 + "px";
    }
    hidePoint();
    svg.onpointermove = svg.onpointerdown = showPoint;
    svg.onpointerleave = svg.onpointercancel = hidePoint;
}

for (const button of metrics) {
    button.onclick = () => {
        activeMetric.setAttribute("aria-pressed", "false");
        activeMetric = button;
        activeMetric.setAttribute("aria-pressed", "true");
        drawGraph();
    };
}
new ResizeObserver(drawGraph).observe(chart);

function renderSales() {
    refreshFilters();
    const list = document.getElementById("saleList");
    list.replaceChildren();
    document.getElementById("history").hidden = !sales.length;
    if (sales.length) salesRow(list, "Product", "Date", "Units", "Profit", "Actions");
    const monthly = new Map();
    function monthTotals(key) {
        if (!monthly.has(key)) monthly.set(key, { profit: 0, fixed: 0, supplies: 0 });
        return monthly.get(key);
    }
    let shippingTotal = 0, fixedTotal = 0, supplyTotal = 0;
    for (const item of supplies) {
        for (const purchase of item.purchases) {
            const cost = purchase.quantity * purchase.unitCents;
            monthTotals(monthIndex(purchase.date.slice(0, 7))).supplies += cost;
            supplyTotal += cost;
        }
    }
    document.getElementById("supplyTotal").textContent = currency.format(supplyTotal / 100);
    const now = monthIndex(currentMonth());
    for (const expense of expenses) {
        const last = expense.end ? Math.min(now, monthIndex(expense.end)) : now;
        for (let month = monthIndex(expense.start); month <= last; month++) {
            monthTotals(month).fixed += expense.cents;
            fixedTotal += expense.cents;
        }
    }
    let totalUnits = 0, totalCents = 0;
    const ordered = sales.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
    for (const sale of ordered) {
        const { shipping, cents } = saleProfit(sale);
        shippingTotal += shipping;
        monthTotals(monthIndex(sale.date.slice(0, 7))).profit += cents;
        totalUnits += sale.quantity;
        totalCents += cents;
        const row = salesRow(list, sale.productName, sale.date, sale.quantity, currency.format(cents / 100));
        row.append(saleActions(sale));
    }
    document.getElementById("sold").textContent = totalUnits.toLocaleString();
    document.getElementById("shippingTotal").textContent = currency.format(shippingTotal / 100);
    document.getElementById("fixedTotal").textContent = currency.format(fixedTotal / 100);
    document.getElementById("profit").textContent = currency.format((totalCents - fixedTotal - supplyTotal) / 100);
    const summary = document.getElementById("monthlySales");
    summary.replaceChildren();
    if (monthly.size) salesRow(summary, "Month", "After shipping", "Fixed costs", "Supplies", "Net profit");
    else summary.textContent = "No sales or expenses yet.";
    for (const [month, totals] of [...monthly].sort(([a], [b]) => b - a)) {
        const label = Math.floor(month / 12) + "-" + String(month % 12 + 1).padStart(2, "0");
        salesRow(summary, label, currency.format(totals.profit / 100),
            currency.format(totals.fixed / 100), currency.format(totals.supplies / 100),
            currency.format((totals.profit - totals.fixed - totals.supplies) / 100));
    }
}

renderProducts();
resetExpenseForm();
renderExpenses();
window.addEventListener("hashchange", showPage);
showPage();

const adminConfirm = document.getElementById("adminConfirm");
const confirmAdmin = document.getElementById("confirmAdmin");
const adminStatus = document.getElementById("adminStatus");
const adminWarnings = {
    generate: "This adds 12 sample products, 6 supplies and 180 past sales to your existing records. They will count toward inventory and financial totals. This cannot be undone in one step.",
    sales: "This permanently deletes all sales history. Current stock quantities and fixed expenses will stay unchanged. This cannot be undone.",
    products: "This permanently deletes all products, their stock quantities and the product draft. Supplies, sales history and fixed expenses will stay. This cannot be undone.",
    all: "This permanently deletes all Stockroom products, supplies, sales, fixed expenses and drafts in this browser and resets your theme. This cannot be undone."
};

function generateSampleData() {
    const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
    const names = ["Desk lamp", "Travel mug", "Canvas tote", "Notebook", "Phone stand", "Backpack",
        "Water bottle", "Desk mat", "Cable pouch", "Laptop sleeve", "Wall clock", "Planter"];
    const colors = ["Sage", "Sand", "Slate", "Navy", "Ivory", "Coral"];
    const samples = names.map(name => {
        const cost = randomInt(350, 3500);
        const shipping = randomInt(150, 650);
        return {
            id: crypto.randomUUID(),
            productName: "Sample · " + colors[randomInt(0, colors.length - 1)] + " " + name,
            productCost: cost / 100,
            shippingCost: shipping / 100,
            sellingPrice: (cost + shipping + randomInt(250, 2200)) / 100,
            stockQuantity: randomInt(5, 90)
        };
    });
    const today = todayTime();
    const history = Array.from({ length: 180 }, (_, i) => {
        // Give each product at least one sale and distribute the rest randomly.
        const item = samples[i] ?? samples[randomInt(0, samples.length - 1)];
        const date = new Date(today - randomInt(1, 365) * dayMs);
        return {
            date: date.toISOString().slice(0, 10), quantity: randomInt(1, 5),
            productId: item.id, productName: item.productName, sellingPrice: item.sellingPrice,
            productCost: item.productCost, shippingCost: item.shippingCost
        };
    });

    const sampleSupplies = [
        ["Toilet paper", "Restroom", 90], ["Hand soap", "Restroom", 340],
        ["Paper towels", "Cleaning", 185], ["Printer paper", "Office", 690],
        ["Packing tape", "Packaging", 295], ["Trash bags", "Cleaning", 45]
    ].map(([name, type, unitCents]) => {
        const item = { name: "Sample · " + name, type, unitCents, stockQuantity: randomInt(3, 60), purchases: [] };
        recordPurchase(item, item.stockQuantity, todayTime() - randomInt(1, 365) * dayMs);
        return item;
    });
    const changes = [
        [suppliesKey, supplies.concat(sampleSupplies)],
        [productsStorageKey, products.concat(samples)],
        [salesKey, sales.concat(history)]
    ];
    const saved = [];
    try {
        for (const [key, records] of changes) {
            const previous = localStorage.getItem(key);
            localStorage.setItem(key, JSON.stringify(records));
            saved.push([key, previous]);
        }
    } catch (error) {
        for (const [key, previous] of saved.reverse()) {
            if (previous === null) localStorage.removeItem(key);
            else localStorage.setItem(key, previous);
        }
        throw error;
    }
    supplies.push(...sampleSupplies);
    products.push(...samples);
    sales.push(...history);
}

function applyAdminAction(action) {
    if (action === "generate") generateSampleData();
    if (action === "sales" || action === "all") {
        localStorage.removeItem(salesKey);
        sales.length = 0;
        saleQuantity.value = 1;
        saleDate.value = "";
        updateSaleDate();
    }
    if (action === "products" || action === "all") {
        localStorage.removeItem(productsStorageKey);
        localStorage.removeItem(draftStorageKey);
        products.length = 0;
        setEditingProduct(null);
    }
    if (action === "all") {
        localStorage.removeItem(suppliesKey);
        supplies.length = 0;
        editSupply(null);
        localStorage.removeItem(expensesKey);
        localStorage.removeItem("inventoryTheme");
        expenses.length = 0;
        resetExpenseForm();
        renderExpenses();
        theme.value = "light";
        delete document.documentElement.dataset.theme;
        rangeStart.value = rangeEnd.value = "";
        metrics[0].click();
    }
    if (action === "generate" || action === "all") {
        allSelected = true;
        graphRange.value = "all";
    }
    renderProducts();
    renderSales();
    renderSupplies();
    renderStock();
}

document.querySelectorAll("#admin button").forEach(button => {
    button.onclick = () => {
        const action = button.dataset.action;
        adminStatus.textContent = "";
        document.getElementById("confirmTitle").textContent = button.textContent + "?";
        document.getElementById("confirmWarning").textContent = adminWarnings[action];
        confirmAdmin.textContent = button.textContent;
        confirmAdmin.classList.toggle("danger", action !== "generate");
        confirmAdmin.onclick = () => {
            adminConfirm.close();
            try {
                applyAdminAction(action);
                adminStatus.textContent = {
                    generate: "Added 12 sample products, 6 supplies and 180 sales.",
                    sales: "Cleared sales history.",
                    products: "Cleared products and the product draft.",
                    all: "Cleared all Stockroom data."
                }[action];
            } catch (error) {
                console.error(error);
                adminStatus.textContent = "Could not complete the action. Check browser storage and try again.";
            }
        };
        adminConfirm.showModal();
    };
});
document.getElementById("cancelAdmin").onclick = () => adminConfirm.close();
menu.addEventListener("close", () => adminStatus.textContent = "");
