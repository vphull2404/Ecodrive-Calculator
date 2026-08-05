import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDZW47JGAWO_caU5GFo5XHxZFlOhOhUYj4",
  authDomain: "plymovent-tree-calculator.firebaseapp.com",
  projectId: "plymovent-tree-calculator",
  storageBucket: "plymovent-tree-calculator.firebasestorage.app",
  messagingSenderId: "183173714595",
  appId: "1:183173714595:web:9be3de7b42d06deb7ca516"
};

const CAD_TO_USD_RATE = 0.71;
const TREE_COST_USD = 0.45;
const TREES_PER_ORDER = 5;
const COLLECTION_NAME = "monthlyTreeDonations";
const STARTING_TREE_TOTAL = 18011;

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const form = document.getElementById("treeForm");
const cadInput = document.getElementById("cadDonation");
const usdInput = document.getElementById("usdDonation");
const ordersInput = document.getElementById("orders");
const totalTreesEl = document.getElementById("totalTrees");
const cumulativeTreesEl = document.getElementById("cumulativeTrees");
const resultNote = document.getElementById("resultNote");
const statusMessage = document.getElementById("statusMessage");
const historyBody = document.getElementById("historyBody");
const saveBtn = document.getElementById("saveBtn");
const resetBtn = document.getElementById("resetBtn");
const cloudStatus = document.getElementById("cloudStatus");

let currentTotal = 0;
let databaseReady = false;

function calculateTrees() {
  const cad = Number(cadInput.value);
  const usd = Number(usdInput.value);
  const orders = Number(ordersInput.value);

  if ([cad, usd, orders].some((value) => Number.isNaN(value) || value < 0)) {
    throw new Error("Please enter valid values of zero or more in all three fields.");
  }

  if (!Number.isInteger(orders)) {
    throw new Error("The number of website orders must be a whole number.");
  }

  const convertedCad = cad * CAD_TO_USD_RATE;
  const combinedUsd = convertedCad + usd;
  const halfAmount = combinedUsd / 2;
  const roundedDonation = Math.ceil(halfAmount);
  const salesTrees = Math.ceil(roundedDonation / TREE_COST_USD);
  const websiteTrees = orders * TREES_PER_ORDER;

  return salesTrees + websiteTrees;
}

function showTotal(total) {
  currentTotal = total;
  totalTreesEl.textContent = total.toLocaleString();
  resultNote.textContent = `Your sales donations and online orders will help plant ${total.toLocaleString()} trees.`;
}

function renderHistory(records) {
  historyBody.innerHTML = "";

  const savedTreesTotal = records.reduce(
    (sum, item) => sum + (Number(item.totalTrees) || 0),
    0
  );
  cumulativeTreesEl.textContent = (STARTING_TREE_TOTAL + savedTreesTotal).toLocaleString();

  if (!records.length) {
    historyBody.innerHTML = '<tr class="empty-row"><td colspan="3">No monthly totals have been saved yet.</td></tr>';
    return;
  }

  records
    .sort((a, b) => (b.year - a.year) || (b.monthNumber - a.monthNumber))
    .forEach((item) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${item.year}</td>
        <td>${item.month}</td>
        <td><strong>${Number(item.totalTrees).toLocaleString()}</strong></td>
      `;
      historyBody.appendChild(row);
    });
}

function setCloudStatus(message, isError = false) {
  cloudStatus.textContent = message;
  cloudStatus.classList.toggle("is-error", isError);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  statusMessage.textContent = "";

  try {
    showTotal(calculateTrees());
  } catch (error) {
    statusMessage.textContent = error.message;
  }
});

saveBtn.addEventListener("click", async () => {
  statusMessage.textContent = "";

  if (currentTotal <= 0) {
    statusMessage.textContent = "Calculate the tree total before saving it.";
    return;
  }

  if (!databaseReady) {
    statusMessage.textContent = "The shared database is not connected yet. Please try again shortly.";
    return;
  }

  const now = new Date();
  const year = now.getFullYear();
  const monthNumber = now.getMonth() + 1;
  const month = now.toLocaleString("en-US", { month: "long" });
  const documentId = `${year}-${String(monthNumber).padStart(2, "0")}`;

  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";

  try {
    await setDoc(
      doc(db, COLLECTION_NAME, documentId),
      {
        year,
        month,
        monthNumber,
        totalTrees: currentTotal,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    statusMessage.textContent = `${month} ${year} was saved to the shared database.`;
  } catch (error) {
    console.error("Unable to save monthly total:", error);
    statusMessage.textContent = "The monthly total could not be saved. Please check the Firebase rules and your internet connection.";
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Save Monthly Total";
  }
});

resetBtn.addEventListener("click", () => {
  form.reset();
  currentTotal = 0;
  totalTreesEl.textContent = "0";
  resultNote.textContent = "Enter the donation and order values below, then select Calculate Trees.";
  statusMessage.textContent = "";
  cadInput.focus();
});

onSnapshot(
  collection(db, COLLECTION_NAME),
  (snapshot) => {
    const records = snapshot.docs.map((item) => item.data());
    databaseReady = true;
    renderHistory(records);
    setCloudStatus("Shared records are connected and visible to everyone using this tool.");
  },
  (error) => {
    console.error("Unable to load monthly history:", error);
    databaseReady = false;
    renderHistory([]);
    setCloudStatus("Unable to connect to the shared database. Check Firebase rules and internet access.", true);
  }
);
