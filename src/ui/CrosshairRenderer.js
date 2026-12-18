export class CrosshairRenderer {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement ? canvasElement.getContext('2d') : null;
  }

  render(config) {
    if (!this.canvas || !this.ctx) return;
    const width = this.canvas.width;
    const height = this.canvas.height;
    const ctx = this.ctx;
    const cx = width / 2;
    const cy = height / 2;

    ctx.clearRect(0, 0, width, height);

    ctx.globalAlpha = config.opacity !== undefined ? config.opacity : 1.0;

    const {
      style = 'cross',
      color = '#00ff66',
      size = 10,
      thickness = 2,
      gap = 4,
      dot = true,
      dotSize = 3,
      outline = true,
      outlineColor = '#000000',
      outlineThickness = 1
    } = config;

    const drawLine = (x1, y1, x2, y2, strokeColor, lineWidth) => {
      ctx.beginPath();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    const drawRect = (x, y, w, h, fillColor, strokeColor, strokeWidth) => {
      if (strokeColor && strokeWidth > 0) {
        ctx.fillStyle = strokeColor;
        ctx.fillRect(x - strokeWidth, y - strokeWidth, w + strokeWidth * 2, h + strokeWidth * 2);
      }
      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, w, h);
    };

    // Draw Center Dot
    if (dot || style === 'dot') {
      const halfD = dotSize / 2;
      drawRect(cx - halfD, cy - halfD, dotSize, dotSize, color, outline ? outlineColor : null, outlineThickness);
    }

    if (style === 'dot') return;

    if (style === 'cross' || style === 'plus_dot' || style === 'cs_classic') {
      const halfThick = thickness / 2;

      // Top line
      drawRect(
        cx - halfThick,
        cy - gap - size,
        thickness,
        size,
        color,
        outline ? outlineColor : null,
        outlineThickness
      );

      // Bottom line
      drawRect(
        cx - halfThick,
        cy + gap,
        thickness,
        size,
        color,
        outline ? outlineColor : null,
        outlineThickness
      );

      // Left line
      drawRect(
        cx - gap - size,
        cy - halfThick,
        size,
        thickness,
        color,
        outline ? outlineColor : null,
        outlineThickness
      );

      // Right line
      drawRect(
        cx + gap,
        cy - halfThick,
        size,
        thickness,
        color,
        outline ? outlineColor : null,
        outlineThickness
      );
    } else if (style === 'circle') {
      // Hollow circular reticle
      const radius = gap + size / 2;
      if (outline) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = thickness + outlineThickness * 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.stroke();
    }
  }
}
