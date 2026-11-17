/* Hình minh họa trang chủ: dùng đúng ảnh gốc, đã TÁCH LỚP bằng scripts/split-hero.py (xem README mục "Hình trang chủ"):
   hero-base.webp  = nền + hub + các đường nối (vùng các khối đã được điền lại bằng nền phẳng)
   hero-left/crm/right/flow.webp = 4 khối (website+biểu mẫu, CRM, chồng thẻ nội dung, quy trình) có viền mềm, cùng kích thước ảnh gốc 1200×1606
   → mỗi khối tự "mọc lên" rồi trôi nhẹ riêng. Lớp phát sáng: bộ lọc SVG tách các điểm ảnh màu cam của chính ảnh, "sóng sáng" chạy qua
   (các lớp cùng kích thước nên sóng đi liền mạch qua cả bức hình). Giao diện tối: đảo sáng bằng CSS filter (xem .hs trong skin.css). */
function heroScene() {
  const alt = 'Minh họa: hub trung tâm điều phối website, CRM, nội dung và quy trình';
  const ly = (name, cls, style = '') => `<div class="hs-ly ${cls}" style="${style}"><div class="hs-bob"><img class="hs-img" src="/assets/hero-${name}.webp" width="1200" height="1606" alt="" decoding="async"><img class="hs-glow" src="/assets/hero-${name}.webp" alt="" aria-hidden="true" decoding="async"></div></div>`;
  return `<div class="hs" role="img" aria-label="${alt}"><div class="hs-fl">
    <svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
      <filter id="hs-or" color-interpolation-filters="sRGB" x="-4%" y="-4%" width="108%" height="108%">
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .6  0 0 0 0 .2  5 0 -5 0 -.95" result="m"/>
        <feGaussianBlur in="m" stdDeviation="5" result="g"/>
        <feMerge><feMergeNode in="g"/><feMergeNode in="m"/></feMerge>
      </filter></defs></svg>
    <div class="hs-base"><img class="hs-img" src="/assets/hero-base.webp" width="1200" height="1606" alt="" decoding="async"><img class="hs-glow" src="/assets/hero-base.webp" alt="" aria-hidden="true" decoding="async"></div>
    ${ly('left', 'l1', '--d:.35s;--t:7.5s;--o:-1s')}
    ${ly('crm', 'l2', '--d:.6s;--t:6.2s;--o:-3s')}
    ${ly('right', 'l3', '--d:.85s;--t:8.4s;--o:-2s')}
    ${ly('flow', 'l4', '--d:1.1s;--t:7s;--o:-4s')}
  </div></div>`;
}
