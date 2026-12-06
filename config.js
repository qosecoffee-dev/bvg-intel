const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbynC9P-Hvdg3JnWz9ppqF7dw-iNz4fHFUc78yaBEsZ-PlwsDB0k-TCt52baRJJyvf-qSw/exec";
if (DEFAULT_API_URL.startsWith("https://script.google.com/")) {
  localStorage.setItem("bvg_intel_api_url", DEFAULT_API_URL);
}
