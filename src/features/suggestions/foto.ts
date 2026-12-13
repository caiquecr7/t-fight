// Reduz a foto no navegador antes de enviar, sem cortar (a carta mostra a foto inteira).
// GIF vira uma imagem parada.

import { SUGESTAO } from '../../shared/sugestoes';

/** Data URL com no máximo SUGESTAO.fotoLado de lado. */
export function reduzirFoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const falhar = (erro: string) => {
      URL.revokeObjectURL(url);
      reject(new Error(erro));
    };
    img.onerror = () => falhar('Não deu para abrir essa imagem.');
    img.onload = () => {
      const escala = Math.min(1, SUGESTAO.fotoLado / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const qualidade of [0.85, 0.65, 0.45]) {
        let data = canvas.toDataURL('image/webp', qualidade);
        // Navegador sem WebP devolve PNG, que pesa demais.
        if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', qualidade);
        if ((data.length * 3) / 4 <= SUGESTAO.fotoBytes) {
          URL.revokeObjectURL(url);
          return resolve(data);
        }
      }
      falhar('A foto é grande demais.');
    };
    img.src = url;
  });
}
