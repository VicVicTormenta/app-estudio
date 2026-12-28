# App de estudio

App web instalable que funciona sin conexión. Guarda las respuestas en el dispositivo y las envía a un repositorio privado al recuperar la red.

En este repositorio solo va la app. Las preguntas y los resultados no se suben aquí.

- Publicación: GitHub Pages, rama `main`. En cada cambio hay que subir `VERSION` en `sw.js`.
- Pruebas: `node pruebas/formula.test.js`, `node pruebas/banco.test.js preguntas.json` `node pruebas/e2e.js preguntas.json`, `recorrido.js`, `temario.js`, `cuentas.js` y `gemini.js` (con Playwright). El banco está en el repositorio privado.
- `fsrs.js` es ts-fsrs 5.4.2 (licencia MIT).
