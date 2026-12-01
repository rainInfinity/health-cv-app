/** 自定义头像选择、拖动裁剪与缩放弹窗，基于本地 FileReader 与离屏 Canvas 导出圆形裁切区域。 */

const STAGE_SIZE = 232;
const CROP_RATIO = 192 / 232;
const OUTPUT_SIZE = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;

/** 将数值限制在给定闭区间内。 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** 计算图片刚好覆盖圆形裁切框时的最小缩放比例。 */
export function computeCoverScale(naturalWidth, naturalHeight, cropDiameter) {
  if (!naturalWidth || !naturalHeight || !cropDiameter) return 1;
  return Math.max(cropDiameter / naturalWidth, cropDiameter / naturalHeight);
}

/** 根据当前缩放倍率限制偏移量，保证圆形裁切区域始终被图片完整覆盖。 */
export function clampCropOffsets(offsetX, offsetY, { naturalWidth, naturalHeight, cropDiameter, zoom }) {
  const scale = computeCoverScale(naturalWidth, naturalHeight, cropDiameter) * zoom;
  const displayWidth = naturalWidth * scale;
  const displayHeight = naturalHeight * scale;
  const maxOffsetX = Math.max(0, (displayWidth - cropDiameter) / 2);
  const maxOffsetY = Math.max(0, (displayHeight - cropDiameter) / 2);
  return {
    offsetX: clamp(offsetX, -maxOffsetX, maxOffsetX),
    offsetY: clamp(offsetY, -maxOffsetY, maxOffsetY),
    scale,
    displayWidth,
    displayHeight,
  };
}

/** 将舞台内的圆形裁切框坐标换算为原图裁切矩形，用于 Canvas 导出。 */
export function computeCropSourceRect({ naturalWidth, naturalHeight, cropDiameter, zoom, offsetX, offsetY }) {
  const { offsetX: clampedX, offsetY: clampedY, scale } = clampCropOffsets(offsetX, offsetY, {
    naturalWidth,
    naturalHeight,
    cropDiameter,
    zoom,
  });
  const size = cropDiameter / scale;
  const sx = clamp(naturalWidth / 2 - (cropDiameter / 2 + clampedX) / scale, 0, Math.max(0, naturalWidth - size));
  const sy = clamp(naturalHeight / 2 - (cropDiameter / 2 + clampedY) / scale, 0, Math.max(0, naturalHeight - size));
  return { sx, sy, size };
}

/** 弹窗内线性图标，统一 24px 视图与 1.8 线宽。 */
function cropperIcon(name) {
  const paths = {
    upload: '<path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.image}</svg>`;
}

/** 判断所选文件是否为图片文件，兼容部分浏览器缺少 MIME 类型的场景。 */
function isImageFile(file) {
  if (!file) return false;
  if (file.type) return file.type.startsWith('image/');
  return /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name || '');
}

/** 挂载自定义头像选择、拖动裁剪与缩放弹窗；返回释放事件与异步回调的清理函数。 */
export function mountAvatarCropper(root, { initialSource = null, onCancel, onConfirm }) {
  let disposed = false;
  let loadSequence = 0;
  let sourceUrl = '';
  let loadedImage = null;
  let zoom = MIN_ZOOM;
  let offsetX = 0;
  let offsetY = 0;

  /** 活跃指针集合，用于区分单指拖动与双指捏合缩放。 */
  const activePointers = new Map();
  let dragState = null;
  let pinchState = null;

  root.innerHTML = `<div class="avatar-cropper">
    <input type="file" class="avatar-crop-file" accept="image/*" hidden>
    <div class="avatar-crop-stage" data-crop-stage tabindex="0" role="application" aria-label="头像裁剪预览区，拖动可调整位置，滚轮或滑块可缩放">
      <button type="button" class="avatar-crop-empty" data-crop-action="choose">
        <span class="avatar-crop-empty-ring" aria-hidden="true">${cropperIcon('upload')}</span>
        <strong>选择本地图片</strong>
        <span>支持 PNG / JPG / WebP 格式</span>
      </button>
      <img class="avatar-crop-image" alt="待裁剪头像预览" draggable="false" hidden>
      <svg class="avatar-crop-mask" viewBox="0 0 232 232" aria-hidden="true" hidden>
        <defs>
          <mask id="avatar-crop-hole">
            <rect width="232" height="232" fill="white"/>
            <circle cx="116" cy="116" r="96" fill="black"/>
          </mask>
        </defs>
        <rect width="232" height="232" fill="rgba(38, 38, 38, 0.56)" mask="url(#avatar-crop-hole)"/>
        <circle cx="116" cy="116" r="96" fill="none" stroke="rgba(255, 255, 255, 0.92)" stroke-width="1.5"/>
        <line x1="116" y1="24" x2="116" y2="208" stroke="rgba(255, 255, 255, 0.22)" stroke-width="1" stroke-dasharray="3 3"/>
        <line x1="24" y1="116" x2="208" y2="116" stroke="rgba(255, 255, 255, 0.22)" stroke-width="1" stroke-dasharray="3 3"/>
      </svg>
    </div>

    <div class="avatar-crop-toolbar" data-crop-toolbar hidden>
      <button type="button" class="avatar-crop-tool-btn" data-crop-action="choose">${cropperIcon('image')}<span>重新选择</span></button>
      <button type="button" class="avatar-crop-tool-btn" data-crop-action="reset">${cropperIcon('reset')}<span>复位</span></button>
    </div>

    <div class="avatar-crop-zoom" data-crop-zoom hidden>
      <button type="button" class="avatar-crop-zoom-btn" data-crop-action="zoom-out" aria-label="缩小头像">${cropperIcon('minus')}</button>
      <input type="range" class="avatar-crop-slider" min="${MIN_ZOOM}" max="${MAX_ZOOM}" step="0.01" value="${MIN_ZOOM}" aria-label="头像缩放比例">
      <button type="button" class="avatar-crop-zoom-btn" data-crop-action="zoom-in" aria-label="放大头像">${cropperIcon('plus')}</button>
      <span class="avatar-crop-zoom-value" data-crop-zoom-value>100%</span>
    </div>

    <p class="avatar-crop-error" data-crop-error role="alert" hidden></p>

    <div class="calendar-actions avatar-crop-actions">
      <button type="button" class="sheet-secondary" data-crop-action="cancel">取消</button>
      <button type="button" class="cta" data-crop-action="confirm" disabled>确认</button>
    </div>
  </div>`;

  const fileInput = root.querySelector('.avatar-crop-file');
  const stage = root.querySelector('[data-crop-stage]');
  const emptyButton = root.querySelector('.avatar-crop-empty');
  const previewImage = root.querySelector('.avatar-crop-image');
  const cropMask = root.querySelector('.avatar-crop-mask');
  const toolbar = root.querySelector('[data-crop-toolbar]');
  const zoomRow = root.querySelector('[data-crop-zoom]');
  const zoomSlider = root.querySelector('.avatar-crop-slider');
  const zoomOutButton = root.querySelector('[data-crop-action="zoom-out"]');
  const zoomInButton = root.querySelector('[data-crop-action="zoom-in"]');
  const zoomValueLabel = root.querySelector('[data-crop-zoom-value]');
  const errorMessage = root.querySelector('[data-crop-error]');
  const confirmButton = root.querySelector('[data-crop-action="confirm"]');

  /** 读取当前舞台及圆形裁切框的实际逻辑像素尺寸。 */
  function currentCropDiameter() {
    const stageWidth = stage.clientWidth || STAGE_SIZE;
    return stageWidth * CROP_RATIO;
  }

  /** 更新错误提示文案。 */
  function setError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = !message;
  }

  /** 将当前缩放与位移同步到预览图、滑块与按钮状态。 */
  function syncView() {
    const hasImage = Boolean(loadedImage);
    emptyButton.hidden = hasImage;
    previewImage.hidden = !hasImage;
    cropMask.toggleAttribute('hidden', !hasImage);
    toolbar.hidden = !hasImage;
    zoomRow.hidden = !hasImage;
    confirmButton.disabled = !hasImage;
    stage.classList.toggle('has-image', hasImage);
    if (!hasImage) return;

    const cropDiameter = currentCropDiameter();
    const clamped = clampCropOffsets(offsetX, offsetY, {
      naturalWidth: loadedImage.naturalWidth,
      naturalHeight: loadedImage.naturalHeight,
      cropDiameter,
      zoom,
    });
    offsetX = clamped.offsetX;
    offsetY = clamped.offsetY;

    previewImage.style.width = `${clamped.displayWidth}px`;
    previewImage.style.height = `${clamped.displayHeight}px`;
    previewImage.style.transform = `translate3d(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px), 0)`;

    zoomSlider.value = zoom.toFixed(2);
    zoomValueLabel.textContent = `${Math.round(zoom * 100)}%`;
    zoomOutButton.disabled = zoom <= MIN_ZOOM + 0.001;
    zoomInButton.disabled = zoom >= MAX_ZOOM - 0.001;
  }

  /** 以裁切圆中心为锚点调整缩放倍率，避免缩放时画面中心漂移。 */
  function setZoom(nextZoom) {
    if (!loadedImage) return;
    const clampedZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    const ratio = clampedZoom / zoom;
    zoom = clampedZoom;
    offsetX *= ratio;
    offsetY *= ratio;
    syncView();
  }

  /** 加载 data URL 图片并初始化居中适配视口。 */
  function loadImageUrl(dataUrl) {
    const sequence = ++loadSequence;
    const image = new Image();
    image.onload = () => {
      if (disposed || sequence !== loadSequence) return;
      if (!image.naturalWidth || !image.naturalHeight) {
        setError('图片尺寸无效，请重新选择');
        return;
      }
      sourceUrl = dataUrl;
      loadedImage = image;
      zoom = MIN_ZOOM;
      offsetX = 0;
      offsetY = 0;
      previewImage.src = dataUrl;
      setError('');
      syncView();
    };
    image.onerror = () => {
      if (disposed || sequence !== loadSequence) return;
      setError('无法读取该图片，请更换其他图片文件');
    };
    image.src = dataUrl;
  }

  /** 读取用户选择的本地文件，统一转为 data URL 以兼容当前静态服务 CSP。 */
  function readImageFile(file) {
    if (!file) return;
    if (!isImageFile(file)) {
      setError('请选择图片格式的文件');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (disposed || typeof reader.result !== 'string') return;
      loadImageUrl(reader.result);
    };
    reader.onerror = () => {
      if (disposed) return;
      setError('文件读取失败，请重试');
    };
    reader.readAsDataURL(file);
  }

  /** 按当前裁切圆区域导出固定尺寸的正方形 PNG data URL。 */
  function exportCroppedAvatar() {
    if (!loadedImage) return null;
    const cropDiameter = currentCropDiameter();
    const { sx, sy, size } = computeCropSourceRect({
      naturalWidth: loadedImage.naturalWidth,
      naturalHeight: loadedImage.naturalHeight,
      cropDiameter,
      zoom,
      offsetX,
      offsetY,
    });
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(loadedImage, sx, sy, size, size, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    return canvas.toDataURL('image/png');
  }

  /** 计算双指间欧氏距离。 */
  function pointerDistance() {
    const points = [...activePointers.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  }

  function onClick(event) {
    const trigger = event.target.closest('[data-crop-action]');
    if (!trigger || !root.contains(trigger) || trigger.disabled) return;
    const action = trigger.dataset.cropAction;
    if (action === 'choose') {
      fileInput.value = '';
      fileInput.click();
      return;
    }
    if (action === 'reset') {
      zoom = MIN_ZOOM;
      offsetX = 0;
      offsetY = 0;
      syncView();
      return;
    }
    if (action === 'zoom-out') {
      setZoom(zoom - ZOOM_STEP);
      return;
    }
    if (action === 'zoom-in') {
      setZoom(zoom + ZOOM_STEP);
      return;
    }
    if (action === 'cancel') {
      onCancel?.();
      return;
    }
    if (action === 'confirm') {
      const dataUrl = exportCroppedAvatar();
      if (!dataUrl) {
        setError('图片裁剪失败，请重新选择');
        return;
      }
      onConfirm?.({ dataUrl, sourceUrl });
    }
  }

  function onFileChange() {
    const file = fileInput.files?.[0];
    if (file) readImageFile(file);
  }

  function onSliderInput() {
    setZoom(Number(zoomSlider.value));
  }

  function onPointerDown(event) {
    if (!loadedImage || event.button > 0) return;
    event.preventDefault();
    stage.setPointerCapture?.(event.pointerId);
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.classList.add('is-dragging');
    if (activePointers.size === 1) {
      dragState = { startX: event.clientX, startY: event.clientY, originX: offsetX, originY: offsetY };
      pinchState = null;
    } else if (activePointers.size === 2) {
      pinchState = { startDistance: pointerDistance(), startZoom: zoom };
      dragState = null;
    }
  }

  function onPointerMove(event) {
    if (!loadedImage || !activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size >= 2 && pinchState?.startDistance > 0) {
      const distance = pointerDistance();
      setZoom(pinchState.startZoom * (distance / pinchState.startDistance));
      return;
    }
    if (activePointers.size === 1 && dragState) {
      offsetX = dragState.originX + (event.clientX - dragState.startX);
      offsetY = dragState.originY + (event.clientY - dragState.startY);
      syncView();
    }
  }

  function onPointerUp(event) {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.delete(event.pointerId);
    if (activePointers.size === 1) {
      const [remaining] = activePointers.values();
      dragState = { startX: remaining.x, startY: remaining.y, originX: offsetX, originY: offsetY };
      pinchState = null;
    } else if (activePointers.size === 0) {
      dragState = null;
      pinchState = null;
      stage.classList.remove('is-dragging');
    }
  }

  function onWheel(event) {
    if (!loadedImage) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
    setZoom(zoom + delta);
  }

  function onKeyDown(event) {
    if (!loadedImage) return;
    const step = 8;
    if (event.key === 'ArrowLeft') { offsetX -= step; }
    else if (event.key === 'ArrowRight') { offsetX += step; }
    else if (event.key === 'ArrowUp') { offsetY -= step; }
    else if (event.key === 'ArrowDown') { offsetY += step; }
    else if (event.key === '+' || event.key === '=') { setZoom(zoom + ZOOM_STEP); event.preventDefault(); return; }
    else if (event.key === '-') { setZoom(zoom - ZOOM_STEP); event.preventDefault(); return; }
    else return;
    event.preventDefault();
    syncView();
  }

  function onDragOver(event) {
    event.preventDefault();
    stage.classList.add('is-drop-target');
  }

  function onDragLeave(event) {
    if (event.relatedTarget && stage.contains(event.relatedTarget)) return;
    stage.classList.remove('is-drop-target');
  }

  function onDrop(event) {
    event.preventDefault();
    stage.classList.remove('is-drop-target');
    const file = event.dataTransfer?.files?.[0];
    if (file) readImageFile(file);
  }

  root.addEventListener('click', onClick);
  fileInput.addEventListener('change', onFileChange);
  zoomSlider.addEventListener('input', onSliderInput);
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', onPointerUp);
  stage.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('keydown', onKeyDown);
  stage.addEventListener('dragover', onDragOver);
  stage.addEventListener('dragleave', onDragLeave);
  stage.addEventListener('drop', onDrop);

  if (initialSource) loadImageUrl(initialSource);

  return () => {
    disposed = true;
    root.removeEventListener('click', onClick);
    fileInput.removeEventListener('change', onFileChange);
    zoomSlider.removeEventListener('input', onSliderInput);
    stage.removeEventListener('pointerdown', onPointerDown);
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerup', onPointerUp);
    stage.removeEventListener('pointercancel', onPointerUp);
    stage.removeEventListener('wheel', onWheel);
    stage.removeEventListener('keydown', onKeyDown);
    stage.removeEventListener('dragover', onDragOver);
    stage.removeEventListener('dragleave', onDragLeave);
    stage.removeEventListener('drop', onDrop);
  };
}
