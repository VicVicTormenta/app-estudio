# App de estudio

App web instalable que funciona sin conexión. Guarda las respuestas en el dispositivo y las envía a un repositorio privado al recuperar la red.

En este repositorio solo va la app. Las preguntas y los resultados no se suben aquí.

- Publicación: GitHub Pages, rama `main`. En cada cambio hay que subir `VERSION` en `sw.js`.
- Pruebas: `node pruebas/formula.test.js` y `node pruebas/e2e.js` (necesita Playwright).
