// Lightweight DOM HUD controller for interact prompts, interaction toasts, and camera view pill (§3, §14, §17 M2).

export function createHud({
  promptElement = document.getElementById('interactPrompt'),
  toastElement = document.getElementById('interactToast'),
  viewBadgeElement = document.getElementById('viewBadge')
} = {}) {
  let toastTimer = 0;
  let lastPromptId = null;

  function showToast(text, duration = 3.5) {
    if (!toastElement || !text) return;
    toastElement.textContent = text;
    toastElement.hidden = false;
    toastTimer = duration;
  }

  function update(dt, { activePrompt = null, cameraMode = 'TP', fpBlend = 0 } = {}) {
    if (viewBadgeElement) {
      const label = fpBlend > 0.02 && fpBlend < 0.98
        ? `VIEW: BLENDING (${Math.round(fpBlend * 100)}%)`
        : `VIEW: ${cameraMode === 'FP' ? 'FIRST PERSON (V)' : 'THIRD PERSON (V)'}`;
      if (viewBadgeElement.textContent !== label) {
        viewBadgeElement.textContent = label;
      }
    }

    if (promptElement) {
      if (activePrompt) {
        if (lastPromptId !== activePrompt.id) {
          promptElement.textContent = activePrompt.prompt;
          lastPromptId = activePrompt.id;
        }
        promptElement.hidden = false;
      } else {
        promptElement.hidden = true;
        lastPromptId = null;
      }
    }

    if (toastTimer > 0) {
      toastTimer = Math.max(0, toastTimer - dt);
      if (toastTimer === 0 && toastElement) {
        toastElement.hidden = true;
      }
    }
  }

  return {
    showToast,
    update,
    dispose() {}
  };
}
