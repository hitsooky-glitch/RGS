const CURRENT_URL = "https://www.cbr-xml-daily.ru/daily_json.js";
const ARCHIVE_URL = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `https://www.cbr-xml-daily.ru/archive/${year}/${month}/${day}/daily_json.js`;
};

const FALLBACK_RATE = 0.00645;
const FALLBACK_SERIES = Array.from({ length: 30 }, (_, index) => ({
  date: new Date(2026, 3, 13 + index),
  rate: Number((0.0062 + Math.sin(index / 4) * 0.00022 + index * 0.00001).toFixed(6)),
}));

const rubInput = document.querySelector("#rub-amount");
const uzsInput = document.querySelector("#uzs-amount");
const rateValue = document.querySelector("#rate-value");
const rateDate = document.querySelector("#rate-date");
const rateStatus = document.querySelector("#rate-status");
const apiSource = document.querySelector("#api-source");
const modeButtons = document.querySelectorAll("[data-mode]");
const canvas = document.querySelector("#rate-chart");
const selectionDate = document.querySelector("#selection-date");
const selectionRate = document.querySelector("#selection-rate");

let rate = FALLBACK_RATE;
let direction = "rub-to-uzs";
let series = FALLBACK_SERIES;
let selectedIndex = series.length - 1;

function formatNumber(value, digits = 2) {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function parseAmount(value) {
  return Number.parseFloat(value.replace(/\s/g, "").replace(",", ".")) || 0;
}

function syncCalculation(source = direction === "rub-to-uzs" ? "rub" : "uzs") {
  const rubles = parseAmount(rubInput.value);
  const soums = parseAmount(uzsInput.value);

  if (direction === "rub-to-uzs") {
    const nextSoums = source === "rub" ? rubles / rate : soums;
    uzsInput.value = source === "rub" ? formatNumber(nextSoums, 2) : uzsInput.value;
    if (source === "uzs") {
      rubInput.value = formatNumber(soums * rate, 2);
    }
  } else {
    const nextRubles = source === "uzs" ? soums * rate : rubles;
    rubInput.value = source === "uzs" ? formatNumber(nextRubles, 2) : rubInput.value;
    if (source === "rub") {
      uzsInput.value = formatNumber(rubles / rate, 2);
    }
  }
}

function setMode(nextMode) {
  direction = nextMode;
  modeButtons.forEach((button) => {
    const active = button.dataset.mode === nextMode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  syncCalculation(direction === "rub-to-uzs" ? "rub" : "uzs");
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function loadCurrentRate() {
  try {
    const data = await fetchJson(CURRENT_URL);
    const uzs = data?.Valute?.UZS;
    if (!uzs) {
      throw new Error("UZS not found");
    }

    rate = uzs.Value / uzs.Nominal;
    rateValue.textContent = `${formatNumber(rate, 4)} RUB за 1 UZS`;
    rateDate.textContent = formatDate(new Date(data.Date));
    rateStatus.textContent = "Актуальный курс загружен из открытого сервиса ЦБ.";
    apiSource.href = "https://www.cbr-xml-daily.ru/";
    syncCalculation("rub");
  } catch {
    rate = FALLBACK_RATE;
    rateValue.textContent = `${formatNumber(rate, 4)} RUB за 1 UZS`;
    rateDate.textContent = formatDate(new Date());
    rateStatus.textContent = "Сервис курса недоступен, показан демонстрационный резервный коэффициент.";
    syncCalculation("rub");
  }
}

function pastDays(count) {
  const today = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (count - index - 1));
    return date;
  });
}

async function loadSeries() {
  try {
    const results = await Promise.allSettled(
      pastDays(36).map(async (date) => {
        const data = await fetchJson(ARCHIVE_URL(date));
        const uzs = data?.Valute?.UZS;
        if (!uzs) {
          throw new Error("UZS not found");
        }
        return {
          date: new Date(data.Date),
          rate: uzs.Value / uzs.Nominal,
        };
      }),
    );

    const loaded = results
      .filter((result) => result.status === "fulfilled")
      .map((result) => result.value)
      .sort((left, right) => left.date - right.date)
      .slice(-30);

    if (loaded.length < 30) {
      throw new Error("Not enough historical points");
    }

    series = loaded;
    selectedIndex = series.length - 1;
  } catch {
    series = FALLBACK_SERIES;
    selectedIndex = series.length - 1;
  }

  updateSelection();
  drawChart();
}

function updateSelection() {
  const point = series[selectedIndex];
  selectionDate.textContent = formatDate(point.date);
  selectionRate.textContent = `${formatNumber(point.rate, 4)} RUB`;
}

function drawChart() {
  if (!canvas) {
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(rect.width, 320);
  const height = Math.max(rect.height, 320);
  canvas.width = width * ratio;
  canvas.height = height * ratio;

  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);

  const padding = { top: 24, right: 18, bottom: 54, left: 58 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const minRate = Math.min(...series.map((point) => point.rate));
  const maxRate = Math.max(...series.map((point) => point.rate));
  const range = maxRate - minRate || 1;
  const slot = chartWidth / series.length;
  const barWidth = Math.max(slot * 0.58, 8);

  context.strokeStyle = "#d8dee8";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(padding.left, padding.top);
  context.lineTo(padding.left, padding.top + chartHeight);
  context.lineTo(padding.left + chartWidth, padding.top + chartHeight);
  context.stroke();

  context.fillStyle = "#475467";
  context.font = "13px Arial";
  for (let step = 0; step <= 4; step += 1) {
    const y = padding.top + (chartHeight / 4) * step;
    const value = maxRate - (range / 4) * step;
    context.strokeStyle = "#eef3f5";
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(padding.left + chartWidth, y);
    context.stroke();
    context.fillText(formatNumber(value, 3), 8, y + 4);
  }

  series.forEach((point, index) => {
    const normalized = (point.rate - minRate) / range;
    const barHeight = Math.max(chartHeight * normalized, 12);
    const x = padding.left + slot * index + (slot - barWidth) / 2;
    const y = padding.top + chartHeight - barHeight;
    const active = index === selectedIndex;

    context.fillStyle = active ? "#f05a3c" : "#1fa187";
    context.fillRect(x, y, barWidth, barHeight);

    if (index % 5 === 0 || index === series.length - 1) {
      context.save();
      context.translate(x + barWidth / 2, padding.top + chartHeight + 18);
      context.rotate(-0.45);
      context.fillStyle = "#475467";
      context.fillText(
        new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit" }).format(point.date),
        -18,
        0,
      );
      context.restore();
    }
  });
}

canvas?.addEventListener("click", (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const paddingLeft = 58;
  const chartWidth = rect.width - 58 - 18;
  const slot = chartWidth / series.length;
  const index = Math.floor((x - paddingLeft) / slot);

  if (index >= 0 && index < series.length) {
    selectedIndex = index;
    updateSelection();
    drawChart();
  }
});

window.addEventListener("resize", drawChart);
rubInput?.addEventListener("input", () => syncCalculation("rub"));
uzsInput?.addEventListener("input", () => syncCalculation("uzs"));
modeButtons.forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));

setMode(direction);
loadCurrentRate();
loadSeries();
