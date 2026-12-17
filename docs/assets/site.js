"use strict";

document.querySelectorAll("[data-copy]").forEach((button) => {
  button.addEventListener("click", async () => {
    const source = document.getElementById(button.dataset.copy);
    if (!source) return;
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = "Copiado";
      setTimeout(() => { button.textContent = "Copiar"; }, 1800);
    } catch (_error) {
      button.textContent = "Selecciona el texto";
    }
  });
});
