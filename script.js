/* ==============================================================
   script.js – Controlador de gastos + gráfico con colores fijos
   ============================================================== */

/* ---------- CONFIGURACIÓN ---------- */
const STORAGE_KEY = 'expenses-data';   // clave de localStorage

/* ---------- MAPA DE COLORES POR CATEGORÍA ----------
   Colores fijos (Material Design) – puedes cambiarlos a tu gusto */
const CATEGORY_COLORS = {
  "Alimentación"    : "#FF6F61",   // coral / Red A200
  "Transporte"      : "#3F51B5",   // indigo / Blue 500
  "Vivienda"        : "#4CAF50",   // verde / Green 500
  "Entretenimiento" : "#FF9800",   // naranja / Amber 400
  "Salud"           : "#E91E63",   // magenta / Pink A200
  "Otros"           : "#9C27B0",   // púrpura / Purple 600
  "Facturas"        : "#00ACC1"    // cian / Cyan 600
};

/* ---------- UTILIDADES ----------
   1️⃣ Formatear fecha ISO → dd/mm/yyyy
   2️⃣ Formatear número a € (2 decimales)
   3️⃣ Generar color aleatorio (fallback) */
function formatDate(isoString) {
  if (!isoString) return '';
  const [year, month, day] = isoString.split('-');
  return (year && month && day) ? `${day}/${month}/${year}` : isoString;
}
function fmt(num) { return `${num.toFixed(2)} €`; }

/* Si alguna categoría no está en el mapa usamos este color aleatorio */
function stringToColor(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
    hash = hash & hash;               // 32‑bits
  }
  const hue = Math.abs(hash) % 360;   // 0‑359
  const saturation = 65;
  const lightness  = 55;
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

/* ---------- CONVERSIÓN DE INPUT ----------
   dd/mm/yyyy → ISO (yyyy‑mm‑dd) antes de guardarlo */
function dmyToIso(dmy) {
  const parts = dmy.split('/');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  const d = day.padStart(2, '0');
  const m = month.padStart(2, '0');
  const y = year;
  return `${y}-${m}-${d}`;
}

/* ---------- ELEMENTOS del DOM ---------- */
const form        = document.getElementById('expense-form');
const dateInput   = document.getElementById('date');      // <input type="text">
const catInput    = document.getElementById('category');
const descInput   = document.getElementById('description');
const amountInput = document.getElementById('amount');

const tableBody   = document.querySelector('#expenses-table tbody');
const totalSpan   = document.getElementById('total');
const catTotalsDiv= document.getElementById('category-totals');
const exportBtn   = document.getElementById('export-csv');
const resetBtn    = document.getElementById('reset');

const generateBtn = document.getElementById('generate-chart');
const pieCanvas   = document.getElementById('pieChart');
let pieChartInstance = null;        // instancia de Chart.js
let lastTotals = {};                // Totales por categoría (para generar el gráfico)

/* ---------- ALMACENAMIENTO ----------
   Guardar / cargar array de gastos */
function saveExpenses(expenses) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}
function loadExpenses() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

/* ---------- DIBUJO DEL GRÁFICO ----------
   Usa colores fijos cuando existan; si no, fallback aleatorio */
function drawChart(totalsByCat) {
  const ctx = pieCanvas;
  if (!ctx) return;

  const categories = Object.keys(totalsByCat);
  const amounts    = Object.values(totalsByCat);

  // ---- Sin datos ----
  if (categories.length === 0) {
    if (pieChartInstance) {
      pieChartInstance.destroy();
      pieChartInstance = null;
    }
    const c = ctx.getContext('2d');
    c.clearRect(0, 0, ctx.width, ctx.height);
    c.font = '16px var(--font-family, sans-serif)';
    c.fillStyle = '#777';
    c.textAlign = 'center';
    c.fillText('Sin datos para graficar', ctx.width / 2, ctx.height / 2);
    return;
  }

  /* ---- COLORES ---- */
  const colors = categories.map(cat => {
    // 1️⃣ Si está en el mapa usamos ese color
    if (CATEGORY_COLORS.hasOwnProperty(cat)) {
      return CATEGORY_COLORS[cat];
    }
    // 2️⃣ Si no, generamos uno aleatorio (fallback)
    return stringToColor(cat);
  });

  // ---- CREACIÓN / ACTUALIZACIÓN ----
  if (pieChartInstance) {
    // Actualizamos datos ya existentes
    pieChartInstance.data.labels = categories;
    pieChartInstance.data.datasets[0].data = amounts;
    pieChartInstance.data.datasets[0].backgroundColor = colors;
    pieChartInstance.update();
    return;
  }

  // Creamos un chart nuevo (el canvas ya está visible)
  pieChartInstance = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: categories,
      datasets: [{
        data: amounts,
        backgroundColor: colors,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: ctx => {
              const label = ctx.label || '';
              const value = ctx.raw || 0;
              return `${label}: ${value.toFixed(2)} €`;
            }
          }
        }
      }
    }
  });
}

/* ---------- RENDER ----------
   Dibuja tabla, totales y guarda los totales por categoría */
function render() {
  const expenses = loadExpenses();

  /* ---- TABLA ---- */
  tableBody.innerHTML = '';
  expenses.forEach((gasto, idx) => {
    // Nos aseguramos de que amount sea número y category esté sin espacios
    const amountNum = Number(gasto.amount);
    const catClean  = gasto.category.trim();

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${formatDate(gasto.date)}</td>
      <td>${catClean}</td>
      <td>${gasto.description}</td>
      <td>${fmt(amountNum)}</td>
      <td class="actions"><button data-id="${idx}">Eliminar</button></td>
    `;
    tableBody.appendChild(tr);
  });

  /* ---- EVENTO ELIMINAR ---- */
  document.querySelectorAll('.actions button').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.id);
      expenses.splice(id, 1);
      saveExpenses(expenses);
      render();           // vuelve a dibujar tabla y totales
    });
  });

  /* ---- TOTAL GENERAL ---- */
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  totalSpan.textContent = fmt(total);

  /* ---- TOTAL POR CATEGORÍA ---- */
  const byCat = {};
  expenses.forEach(e => {
    const cat = e.category.trim();          // normalizamos
    const amt = Number(e.amount);
    byCat[cat] = (byCat[cat] || 0) + amt;
  });
  catTotalsDiv.innerHTML = Object.entries(byCat)
    .map(([cat, val]) => `<p>${cat}: <strong>${fmt(val)}</strong></p>`)
    .join('');

  // Guardamos para generar el gráfico más tarde
  lastTotals = byCat;

  /* ---- BOTÓN REINICIAR ---- */
  if (expenses.length > 0) resetBtn.classList.remove('hidden');
  else resetBtn.classList.add('hidden');
}

/* ---------- FORMULARIO ----------
   Añadir gasto (con conversión de fecha) */
form.addEventListener('submit', e => {
  e.preventDefault();

  // Convertimos dd/mm/yyyy → ISO antes de guardarlo
  const isoDate = dmyToIso(dateInput.value.trim());

  // Construimos el objeto gasto
  const gasto = {
    date:        isoDate,                     // ISO (yyyy‑mm‑dd)
    category:    catInput.value.trim(),
    description: descInput.value.trim(),
    amount:      parseFloat(amountInput.value) // número
  };

  // Validación mínima (el pattern del input ya controla el formato)
  if (!isoDate ||
      !gasto.category ||
      !gasto.description ||
      isNaN(gasto.amount)) {
    alert('Rellena todos los campos correctamente (fecha en formato dd/mm/aaaa).');
    return;
  }

  const expenses = loadExpenses();
  expenses.push(gasto);
  saveExpenses(expenses);
  form.reset();
  dateInput.focus();
  render();
});

/* ---------- REINICIAR ----------
   Borra todo, destruye el chart y oculta el canvas */
resetBtn.addEventListener('click', () => {
  if (confirm('¿Borrar todos los gastos?')) {
    localStorage.removeItem(STORAGE_KEY);
    if (pieChartInstance) {
      pieChartInstance.destroy();
      pieChartInstance = null;
    }
    render();
    // Ocultar canvas y volver a mostrar el botón “Generar gráfico”
    pieCanvas.style.display = 'none';
    generateBtn.classList.remove('hidden');
  }
});

/* ---------- GENERAR GRÁFICO ----------
   1️⃣ Mostrar canvas (debe estar visible)
   2️⃣ Dibujar / actualizar chart con los totales
   3️⃣ Ocultar botón después de crear */
generateBtn.addEventListener('click', () => {
  if (Object.keys(lastTotals).length === 0) {
    alert('No hay datos para generar el gráfico.');
    return;
  }

  // Paso 1 – mostrar canvas (necesario para que Chart.js obtenga ancho/alto)
  pieCanvas.style.display = 'block';

  // Paso 2 – crear o actualizar el gráfico (usa colores fijos)
  drawChart(lastTotals);

  // Paso 3 – ocultar el botón “Generar gráfico”
  generateBtn.classList.add('hidden');
});

/* ---------- EXPORTAR CSV ----------
   Exporta con fecha dd/mm/yyyy y apóstrofe para que Excel la mantenga */
exportBtn.addEventListener('click', () => {
  const expenses = loadExpenses();
  if (!expenses.length) {
    alert('No hay datos para exportar.');
    return;
  }

  const header = ['Fecha', 'Categoría', 'Descripción', 'Monto (€)'];
  const rows = expenses.map(e => [
    `'${formatDate(e.date)}`,            // apóstrofe → texto en Excel
    e.category.trim(),
    `"${e.description.replace(/"/g, '""')}"`,
    Number(e.amount).toFixed(2)
  ]);

  const csvContent = [header, ...rows]
    .map(r => r.join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href    = url;
  a.download = 'gastos.csv';
  a.click();
  URL.revokeObjectURL(url);
});

/* ---------- INICIALIZAR ----------
   Renderizamos al cargar la página */
document.addEventListener('DOMContentLoaded', render);
