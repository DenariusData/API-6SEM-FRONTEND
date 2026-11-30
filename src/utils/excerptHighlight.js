// Destaque do trecho no visualizador (AKA-71).
// O back devolve cada retângulo do trecho em fração da página (0 a 1); aqui ele
// vira posição e tamanho em %, para ficar no lugar certo em qualquer zoom.

const clamp = (value) => Math.min(Math.max(Number(value) || 0, 0), 1);
const percent = (value) => `${(value * 100).toFixed(2)}%`;

export function rectangleStyle(rectangle) {
  const x0 = clamp(rectangle?.x0);
  const y0 = clamp(rectangle?.y0);
  const x1 = Math.max(clamp(rectangle?.x1), x0);
  const y1 = Math.max(clamp(rectangle?.y1), y0);

  return {
    left: percent(x0),
    top: percent(y0),
    width: percent(x1 - x0),
    height: percent(y1 - y0),
  };
}
