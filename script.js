let model = null;
let webcam = null;
let webcamRunning = false;
let maxPredictions = 0;
let predictLoopId = null;
const AUTO_MODEL_BASE = "./";

const $ = (id) => document.getElementById(id);

const modelMessage = $("modelMessage");
const heroStatus = $("heroStatus");
const inputStatus = $("inputStatus");
const predictionStatus = $("predictionStatus");
const cameraBox = $("cameraBox");

function setMessage(text, good=false) {
  modelMessage.textContent = text;
  modelMessage.style.color = good ? "#2f6b45" : "";
  heroStatus.textContent = good ? "Connected" : "Ready to connect";
}

function renderPrediction(predictions) {
  predictions.sort((a,b) => b.probability - a.probability);
  const top = predictions[0];
  $("topLabel").textContent = top.className;
  $("topConfidence").textContent = `${Math.round(top.probability * 100)}%`;
  predictionStatus.textContent = "LIVE";

  $("predictions").innerHTML = predictions.map(p => `
    <div class="prediction-row">
      <span>${escapeHtml(p.className)}</span>
      <div class="bar"><i style="width:${Math.max(0, Math.min(100, p.probability*100))}%"></i></div>
      <strong>${Math.round(p.probability*100)}%</strong>
    </div>
  `).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
}

async function loadModelFromFiles(files) {
  const list = [...files];
  const modelFile = list.find(f => f.name === "model.json" || f.name.toLowerCase().includes("model"));
  const metadataFile = list.find(f => f.name === "metadata.json" || f.name.toLowerCase().includes("metadata"));
  const weightsFile = list.find(f => f.name.endsWith(".bin"));

  if (!modelFile || !metadataFile || !weightsFile) {
    setMessage("Please select all three files together: model.json, metadata.json and the .bin weights file (Ctrl/Cmd-click to multi-select).");
    return;
  }
  try {
    setMessage("Loading model…");
    model = await tmImage.loadFromFiles(modelFile, weightsFile, metadataFile);
    maxPredictions = model.getTotalClasses();
    setMessage(`Model connected · ${maxPredictions} classes detected.`, true);
    $("inputStatus").textContent = "READY";
  } catch (err) {
    console.error(err);
    setMessage(`Could not load the model — ${err.message || err}`);
  }
}

$("loadFilesBtn").addEventListener("click", () => $("modelFiles").click());
$("modelFiles").addEventListener("change", e => {
  if (e.target.files.length) loadModelFromFiles(e.target.files);
});

$("loadUrlBtn").addEventListener("click", () => $("urlBox").classList.toggle("hidden"));

$("connectUrl").addEventListener("click", async () => {
  const raw = $("modelUrl").value.trim();
  if (!raw) return setMessage("Paste the model URL first.");
  const base = raw.endsWith("/") ? raw : raw + "/";
  try {
    setMessage("Connecting to hosted model…");
    model = await tmImage.load(base + "model.json", base + "metadata.json");
    maxPredictions = model.getTotalClasses();
    setMessage(`Model connected · ${maxPredictions} classes detected.`, true);
    $("inputStatus").textContent = "READY";
  } catch (err) {
    console.error(err);
    setMessage(`Could not connect — ${err.message || err}. Make sure the URL is the hosted Teachable Machine model URL (from the "Upload" tab after training, not a link to model.json itself).`);
  }
});

$("startCamera").addEventListener("click", async () => {
  if (!model) return setMessage("Connect the Teachable Machine model before starting the camera.");
  if (webcamRunning) return;

  try {
    webcam = new tmImage.Webcam(360, 360, true);
    await webcam.setup();
    await webcam.play();
    webcamRunning = true;
    cameraBox.innerHTML = "";
    cameraBox.appendChild(webcam.canvas);
    inputStatus.textContent = "CAMERA ON";
    predictLoop();
  } catch (err) {
    console.error(err);
    setMessage("Camera access was not available. Allow camera permission and run the site from a secure/local server.");
  }
});

async function predictLoop() {
  if (!webcamRunning || !webcam || !model) return;
  webcam.update();
  const prediction = await model.predict(webcam.canvas);
  renderPrediction(prediction);
  predictLoopId = requestAnimationFrame(predictLoop);
}

$("stopCamera").addEventListener("click", () => {
  webcamRunning = false;
  if (predictLoopId) cancelAnimationFrame(predictLoopId);
  if (webcam) webcam.stop();
  inputStatus.textContent = "STOPPED";
});

$("imageInput").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  if (!model) return setMessage("Connect the Teachable Machine model before uploading an image.");

  webcamRunning = false;
  if (webcam) webcam.stop();
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = async () => {
    cameraBox.innerHTML = "";
    cameraBox.appendChild(img);
    inputStatus.textContent = "IMAGE";
    const prediction = await model.predict(img);
    renderPrediction(prediction);
    URL.revokeObjectURL(url);
  };
  img.src = url;
});

async function autoLoadModel() {
  if (location.protocol === "file:") {
    setMessage("You're opening this file directly — browsers block local model loading that way. Run a local server (see instructions) or use the buttons below to load your model files manually.");
    return;
  }
  try {
    setMessage("Loading waste classification model…");
    model = await tmImage.load(AUTO_MODEL_BASE + "model.json", AUTO_MODEL_BASE + "metadata.json");
    maxPredictions = model.getTotalClasses();
    setMessage(`Model connected · ${maxPredictions} classes detected.`, true);
    inputStatus.textContent = "READY";
  } catch (err) {
    console.warn("Auto-load failed, falling back to manual load.", err);
    setMessage(`Auto-load failed (${err.message || err}). Load your model.json, metadata.json and weights.bin below, or use the hosted model URL.`);
  }
}

autoLoadModel();
