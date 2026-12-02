# Juegos de aprendizaje por refuerzo (versión web)

Cada juego vive en su **propia carpeta** y no depende del otro. Son archivos estáticos
(HTML + CSS + JavaScript), así que funcionan en GitHub Pages sin servidor ni instalación.

```
web/
├── index.html              página de inicio con los juegos
├── lago-congelado/
│   ├── index.html          estructura de la página
│   ├── css/estilos.css     aspecto visual
│   └── js/
│       ├── ambiente.js     REGLAS del lago (mapa, resbalón, recompensas)
│       ├── agente.js       APRENDIZAJE POR REFUERZO (tabla Q, Q-Learning / SARSA, episodio)
│       └── interfaz.js     LO VISUAL (dibujo, botones, paneles "qué piensa" y fórmula)
└── dots-and-boxes/
    ├── index.html
    ├── css/estilos.css
    └── js/
        ├── ambiente.js     REGLAS del juego (líneas, cajas, turnos)
        ├── agente.js       APRENDIZAJE POR REFUERZO (características, Q = w·φ, rivales, partida)
        └── interfaz.js     LO VISUAL (tablero, clics, pesos, fórmula, gráfica)
```

## Probar en tu computadora

Abre `web/index.html` con doble clic, o levanta un servidor local:

```powershell
python -m http.server 8000 --directory web
```

y entra a <http://localhost:8000>.

## Publicar en GitHub Pages

1. Sube el proyecto a un repositorio de GitHub.
2. En el repositorio: **Settings → Pages → Source: GitHub Actions**.
3. El flujo `.github/workflows/pages.yml` publica la carpeta `web/` en cada `push` a `main`.
4. La página queda en `https://<tu-usuario>.github.io/<nombre-del-repo>/`.
