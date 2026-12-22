# La baraja mágica

Juego de cartas en 3D. Cada carta se gana con un reto distinto (batalla espacial, carrera, memorama y sombreros) y solo muestra un número. La última carta no tiene juego: se gana con un beso.

## Publicar

1. Crea un repositorio en GitHub (público si tu plan es gratuito) y sube todo el contenido de esta carpeta a la rama `main`, incluida la carpeta `.github`.
2. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Abre la pestaña **Actions** y ejecuta "Publicar en GitHub Pages" (o haz otro `push`).
4. La dirección aparece al terminar: `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

Por terminal:

```bash
git init -b main
git add .
git commit -m "La baraja magica"
git remote add origin https://github.com/TU-USUARIO/NOMBRE-DEL-REPO.git
git push -u origin main
```

## Agregar más regalos

Cambia el número en `site/config.js` y haz `push`. El progreso se conserva. La última carta siempre es la del beso; a partir del sexto regalo los juegos se repiten en orden.

**No escribas en el repositorio qué es cada regalo**: el repositorio y la página se pueden leer.

## Reiniciar (para tus pruebas)

Agrega `?reiniciar` al final de la dirección. El progreso vive en cada navegador, así que tus pruebas no afectan a su teléfono.

## Probar en tu computadora

```bash
cd site && python3 -m http.server 8000
```
