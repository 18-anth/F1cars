# F1 Racing 2.0

Para ejecutar el juego en Windows, haz doble clic en `abrir_juego.bat`.

También puedes abrir directamente `los_kukis_racing_2.html` con Chrome, Edge o Firefox.

Controles:

- Flechas: conducir y frenar.
- `R`: recolocar el vehículo.
- `C`: cambiar la cámara.
- `N`: activar o pausar el ciclo día/noche.
- `Esc`: volver al garaje.

## Historial de cambios

- **Circuitos y conducción.** El garaje incorpora Eses del Estuario, Puerto de Niebla y Filo del Cóndor. Se corrigieron dos horquillas de Technical Hairpins. La pendiente, el peralte y la lluvia afectan al agarre del coche y al punto de frenada de los rivales.
- **Radio de carrera.** Cinco pistas nuevas se alternan con el tema original. La cabina muestra el título y el volumen musical predeterminado subió del 25 % al 32 %.

## Inialización

´´´python

curl.exe --max-time 5 -sS -o NUL -w "%{http_code}" <http://127.0.0.1:8766/index.html>

´´´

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
