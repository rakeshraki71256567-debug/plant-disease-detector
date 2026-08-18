const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const startCameraBtn = document.getElementById('start-camera');
const captureBtn = document.getElementById('capture-btn');
const fileInput = document.getElementById('file-input');
const uploadBtn = document.getElementById('upload-btn');
const dropZone = document.getElementById('drop-zone');
const preview = document.getElementById('preview');
const previewImg = document.getElementById('preview-img');
const analyzeBtn = document.getElementById('analyze-btn');
const loading = document.getElementById('loading');

let selectedFile = null;
let stream = null;

// Start Camera
startCameraBtn.addEventListener('click', async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ 
      video: { facingMode: 'environment' } // back camera on mobile
    });
    video.srcObject = stream;
    startCameraBtn.classList.add('hidden');
    captureBtn.classList.remove('hidden');
  } catch (err) {
    alert("Camera access denied or not available. Please upload a photo instead.");
  }
});

// Capture Photo from Camera
captureBtn.addEventListener('click', () => {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);

  canvas.toBlob((blob) => {
    selectedFile = new File([blob], "camera_photo.jpg", { type: "image/jpeg" });
    previewImg.src = URL.createObjectURL(blob);
    preview.classList.remove('hidden');

    // Stop camera
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }
    video.classList.add('hidden');
    captureBtn.classList.add('hidden');
  }, 'image/jpeg', 0.9);
});

// Upload from Gallery
uploadBtn.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', (e) => {
  selectedFile = e.target.files[0];
  if (selectedFile) {
    previewImg.src = URL.createObjectURL(selectedFile);
    preview.classList.remove('hidden');
  }
});

// Helper function to read file as Base64 for localStorage persistence
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
  });
}

// Analyze Button → Go to Results Page
analyzeBtn.addEventListener('click', async () => {
  if (!selectedFile) return alert("Please take or upload a photo first");

  loading.classList.remove('hidden');
  analyzeBtn.disabled = true;

  const formData = new FormData();
  formData.append('file', selectedFile);

  try {
    // 1. Send request to hosted Render API
    const response = await fetch('https://plant-disease-detector-62l1.onrender.com/analyze', {
      method: 'POST',
      body: formData
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.detail || "Analysis failed");

    // 2. Convert file to Base64 so result.html can render it across page redirection
    const base64Image = await fileToBase64(selectedFile);

    // 3. Save result and base64 image to localStorage
    localStorage.setItem('analysisResult', JSON.stringify(data));
    localStorage.setItem('analyzedImage', base64Image);

    // 4. Navigate to results page
    window.location.href = 'result.html';

  } catch (err) {
    alert("Error: " + err.message);
  } finally {
    loading.classList.add('hidden');
    analyzeBtn.disabled = false;
  }
});
