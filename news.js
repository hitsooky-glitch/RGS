document.querySelectorAll("[data-toggle-news]").forEach((button) => {
  button.addEventListener("click", () => {
    const card = button.closest(".news-card");
    const fullText = card?.querySelector(".news-full");

    if (!fullText) {
      return;
    }

    const willOpen = fullText.hasAttribute("hidden");
    fullText.toggleAttribute("hidden", !willOpen);
    button.textContent = willOpen ? "Скрыть" : "Показать";
    button.setAttribute("aria-expanded", String(willOpen));
  });
});
