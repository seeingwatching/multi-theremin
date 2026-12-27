function standaloneBoot(initialState, files) {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('stage'));
  let stored = initialState;
  const controls = { get: () => stored, set: (key, value) => { stored = value; }, onChange: () => {} };
  let video = null;
  let cameraTimer = 0;
  const api = {
    getMousePos: (e) => {
      const r = canvas.getBoundingClientRect();
      const s = Math.min(r.width / canvas.width, r.height / canvas.height);
      return { x: (e.clientX - r.left - (r.width - canvas.width * s) / 2) / s, y: (e.clientY - r.top - (r.height - canvas.height * s) / 2) / s };
    },
    requestCamera: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
    onCameraFrame: (callback) => {
      clearInterval(cameraTimer);
      cameraTimer = setInterval(() => {
        if (!video || !video.videoWidth) return;
        const off = new OffscreenCanvas(video.videoWidth, video.videoHeight);
        off.getContext('2d').drawImage(video, 0, 0);
        callback({ canvas: off });
      }, 40);
    },
    stopCamera: (stream) => { clearInterval(cameraTimer); stream.getTracks().forEach((t) => t.stop()); video = null; },
    capture: () => {},
    startRecording: () => {},
    stopRecording: () => {}
  };
  const request = api.requestCamera;
  api.requestCamera = async (constraints) => {
    const stream = await request(constraints);
    video = document['createElement']('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    return stream;
  };
  startApp({ canvas, ctx: canvas.getContext('2d'), controls, api, standalone: true, files });
}