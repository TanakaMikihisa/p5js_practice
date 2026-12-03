function download(blob, name, extension) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const title = name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'artwork';
  link.href = url;
  link.download = `${title}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function recordArtwork(art, work, startSeconds, createRenderer, mimeType) {
  const duration = 10_000;
  const fps = 15;
  const canvas = document.createElement('canvas');
  canvas.width = art.width;
  canvas.height = art.height;
  const context = canvas.getContext('2d');
  const frame = context.createImageData(canvas.width, canvas.height);
  const draw = createRenderer(canvas.width, canvas.height);
  const paint = seconds => {
    draw(frame.data, seconds, [], work);
    context.putImageData(frame, 0, 0);
  };
  const stream = canvas.captureStream(fps);
  let timer;
  let end;
  try {
    const recorder = new MediaRecorder(stream, {mimeType});
    return await new Promise((resolve, reject) => {
      const chunks = [];
      recorder.ondataavailable = ({data}) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = ({error}) => reject(error);
      recorder.onstop = () => {
        if (!chunks.length) {
          reject(new Error('No recorded frames'));
          return;
        }
        resolve(new Blob(chunks, {type: mimeType}));
      };
      recorder.start();
      paint(startSeconds);
      const started = performance.now();
      timer = setInterval(() => {
        try {
          paint(startSeconds + Math.min(performance.now() - started, duration) / 1000);
        } catch (error) {
          reject(error);
        }
      }, 1000 / fps);
      end = setTimeout(() => {
        clearInterval(timer);
        if (recorder.state !== 'inactive') recorder.stop();
      }, duration);
    });
  } finally {
    clearInterval(timer);
    clearTimeout(end);
    for (const track of stream.getTracks()) track.stop();
  }
}

export function bindCapture(art, currentArtwork, currentSeconds, createRenderer) {
  const image = document.querySelector('#capture-image');
  const video = document.querySelector('#capture-video');
  const status = document.querySelector('#capture-status');
  const mimeType = typeof MediaRecorder !== 'undefined' && typeof art.captureStream === 'function' &&
    ['video/mp4', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));

  image.disabled = false;
  video.disabled = !mimeType;

  image.onclick = () => {
    const {name} = currentArtwork();
    status.textContent = '';
    art.toBlob(blob => {
      if (blob) download(blob, name, 'png');
      status.textContent = blob ? '画像を保存しました' : '画像を保存できませんでした';
    }, 'image/png');
  };
  video.onclick = async () => {
    if (video.hasAttribute('aria-busy')) return;
    const work = structuredClone(currentArtwork());
    const seconds = currentSeconds();
    video.setAttribute('aria-disabled', 'true');
    video.setAttribute('aria-busy', 'true');
    status.textContent = '動画を作成中';
    try {
      const blob = await recordArtwork(art, work, seconds, createRenderer, mimeType);
      download(blob, work.name, mimeType === 'video/mp4' ? 'mp4' : 'webm');
      status.textContent = '動画を保存しました';
    } catch (error) {
      console.error(error);
      status.textContent = '動画を保存できませんでした';
    } finally {
      video.removeAttribute('aria-disabled');
      video.removeAttribute('aria-busy');
    }
  };
}
