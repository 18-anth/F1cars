# F1 Racing 2.0

## Versión web

Requisitos: Node.js 18 o superior y npm. La primera vez, instala las dependencias
y arranca el servidor local:

```powershell
npm install
npm start
```

Abre la dirección local que muestra Vite (normalmente `http://127.0.0.1:5173`).
En adelante, basta con ejecutar `npm start`. Para generar el paquete web listo
para publicar:

```powershell
npm run build
```

El resultado queda en `dist/`. Sube todo el contenido de esa carpeta a un
hosting de archivos estáticos (por ejemplo, GitHub Pages, Netlify o itch.io).
Para probar el paquete localmente antes de publicarlo, ejecuta `npm run preview`.
Three.js y los recursos del juego se incluyen en el paquete; no depende de un
CDN. La música y efectos de audio hacen que el paquete sea grande.

## Ejecución en Windows

Haz doble clic en `abrir_juego.bat`.

También puedes servir el juego por HTTP local con cualquier servidor estático.

Controles:

- Flechas: conducir y frenar.
- `Espacio`, `P` o el botón **PAUSAR**: pausar/continuar la carrera.
- `Mayús`: freno de mano.
- Flecha abajo: frena; mantenla pulsada al detenerte para ir marcha atrás.
- `R`: recolocar el vehículo.
- `C`: cambiar la cámara.
- `N`: activar o pausar el ciclo día/noche.
- `Esc`: volver al garaje.

Las carreras duran tres vueltas. Todos salen detrás de la línea de meta. Durante
la carrera se muestran tu posición, las vueltas restantes y la diferencia con
el rival más cercano. Si todos los rivales terminan antes que tú, la carrera
finaliza y quedas fuera.

## Historial de cambios

- **Circuitos y conducción.** El garaje incorpora Eses del Estuario, Puerto de Niebla y Filo del Cóndor. Se corrigieron dos horquillas de Technical Hairpins. La pendiente, el peralte y la lluvia afectan al agarre del coche y al punto de frenada de los rivales.
- **Radio de carrera.** Cinco pistas nuevas se alternan con el tema original. La cabina muestra el título y el volumen musical predeterminado subió del 25 % al 32 %.

## Three.js resource ownership

`src/core/resourceScope.js` provides `ResourceScope` for resources owned by a
vehicle, track, particle pool, or the application. Track an Object3D tree or an
individual geometry, material, or texture with its owning scope; disposing a
scope releases each unique resource once. References shared between scopes are
counted, and the last owner releases the GPU resource. Material texture slots
are enumerated explicitly rather than recursively disposing arbitrary values.

Keep global assets in an application-lifetime scope and dispose vehicle, track,
and effect scopes before that scope. `scene.environment` is owned separately
from any material that uses it. If adding an HDRI/PMREM pipeline, retain the
source texture and register the PMREM render target with
`ResourceScope.trackRenderTarget()` and the generator with
`ResourceScope.trackDisposable()` in the global environment owner. Target
disposal is deferred while tracked material scopes still borrow its texture.
Do not create PMREM output during a vehicle rebuild.

For future GLTF/GLB assets, track the loaded scene with a scope and ensure all
clones that share its geometry, materials, or textures have their own tracked
ownership before releasing the source. Stop and uncache animation mixers and
dispose owned skeletons separately; they are not ordinary material textures
or geometries. Extend the explicit material texture-slot list when introducing
new Three.js material maps.

Run the dependency-free ownership tests with:

```powershell
node --experimental-default-type=module --test tests
```
