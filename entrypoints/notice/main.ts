import "@/assets/tailwind.css";

const message = new URLSearchParams(location.search).get("message") ?? "Something went wrong. Please try again.";
document.getElementById("message")!.textContent = message;
document.getElementById("close")!.addEventListener("click", () => window.close());