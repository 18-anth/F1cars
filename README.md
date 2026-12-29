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

## Texturas PBR de vehículos

Las seis configuraciones jugables usan ahora como carrocería el Ferrari 458
Italia GLB del ejemplo de Three.js, conservando sus estadísticas, colores
predeterminados y personalización. El modelo se carga localmente desde
`public/models/ferrari.glb`; el decodificador Draco también está incluido en
`public/draco/`, sin dependencias de CDN. La atribución CC BY 4.0 del modelo y
la licencia del decodificador se distribuyen junto a esos archivos. No se copia
el HDRI del ejemplo: se mantienen la iluminación y el entorno procedural del
juego.

La biblioteca de texturas procedurales y el ensamblado de materiales viven en
`src/materials/vehicleTextureLibrary.js` y `src/materials/vehicleMaterials.js`.
Generan mapas locales `DataTexture` (albedo, roughness, metalness y normal)
sin descargar imágenes ni añadir dependencias. Los mapas de color usan
`SRGBColorSpace`; los mapas de datos usan `NoColorSpace`. Mipmaps y repetición
controlada reducen aliasing en carrocerías, fibra de carbono, caucho y llantas.
El formato actual es RGBA8 procedural en memoria; no se cargan archivos raster.
Al añadir imágenes locales, admite PNG/WebP para color con transparencia y
mapas de datos sin pérdida; evita JPEG para normal, roughness y metalness.

`createVehicleMaterials` crea los materiales específicos y `car.js` registra
sus materiales con el alcance de vida del vehículo. Los mapas y los materiales
base de caucho, llanta y carbono se comparten en cachés por calidad, retenidas
en el alcance global de autos y liberadas por `disposeSharedCarResources()`
después de destruir los vehículos. Baja usa mapas esenciales a 128²; media
añade normales seleccionadas a 256²; alta usa mapas PBR completos a 512².
No se crean mapas AO: las geometrías no tienen UV2 ni hay datos AO horneados
útiles.
`VEHICLE_MATERIAL_PROFILES` asigna a cada vehículo su conjunto de familias de
textura y parámetros base de pintura. Las escamas metalizadas son sutiles,
con variación acotada de roughness y clearcoat; el acabado `pearl` simula
iridiscencia PBR, mientras `matte` reduce metalness y clearcoat. Se mantiene
una textura de pintura neutra para tintar por vehículo. La fibra usa un tejido
bidireccional de escala fina y mapas normales; los neumáticos incluyen relieve
de banda y marcas de flanco sin añadir polígonos.

Los vehículos devueltos por `createPlayerCar` y `createRivalCar` exponen
`setCustomization(patch)`, `resetCustomization()` y una propiedad de lectura
`customization`. Los campos disponibles son `primaryColor`, `secondaryColor`,
`finish` (`metallic`, `pearl`, `matte`), `carbonFiber`, `carbonColor`,
`wheelColor` y `vinyl`. Por ejemplo:

```js
player.setCustomization({
  primaryColor: "#0b68d1",
  secondaryColor: "#f6c900",
  finish: "pearl",
  wheelColor: 0x222831,
  vinyl: { number: "27", stripes: true, pattern: "speed", logo: "KUKIS" },
});
```

En el garaje, los controles de **Personalización** aplican estos ajustes en
tiempo real: colores principal, secundario y de llantas; acabado; fibra de
carbono; número, texto de logotipo y patrón del vinilo. **Restablecer** devuelve
el vehículo seleccionado a sus valores predeterminados.

El cambio de color o acabado modifica materiales existentes; solo una
personalización que afecte fibra o llantas crea una variante de material por
vehículo. Los vinilos se rasterizan como `CanvasTexture` por vehículo y se
mezclan en el shader sobre UV existentes; no duplican superficies ni producen
z-fighting. Cada textura personalizada pertenece a su `ResourceScope` y se
libera al sustituir el diseño o destruir el auto; las texturas PBR comunes
siguen compartidas. Para añadir materiales, amplía `createVehicleMaterials`;
para nuevos mapas, añade el generador/caché en `vehicleTextureLibrary.js` y
regístralo mediante `trackTexture`.

## Catalogo y construccion de vehiculos

`src/data/vehicleCatalog.js` es la fuente central de los seis IDs, nombres,
estadisticas, perfiles de fisica y materiales. Para registrar otro vehiculo,
anade una definicion con `id`, `name`, `category`, `description`,
`modelType` y `performance` (`max`, `acc`, `grip`); usa una categoria valida y
un perfil de fisica existente o registra un perfil con sus valores medidos.
Los IDs de material deben corresponder con `VEHICLE_MATERIAL_PROFILES`.
`modelPath` es relativo a los recursos publicos y obligatorio para modelos
`gltf`/`hybrid`. Los metadatos opcionales del modelo son `dimensions`,
`wheelPositions` y `modelConfig` (`orientation`, `scale`, `visualDimensions`,
`wheelMounts`, `materialRoles`, `supportsCustomization` y `sharedResources`).
No se deben completar dimensiones o pivotes hasta medirlos en el asset; los
pivotes nombrados del GLB actual siguen siendo la fuente de verdad.

`validateVehicleDefinitions()` valida registros y se ejecuta sobre el catalogo
al cargar el modulo. `createPlayerVehicle({ THREE, world, vehicleId })` y
`createRivalVehicle({ THREE, world, vehicleId, color })`, de
`src/entities/vehicleFactory.js`, adaptan el ID al constructor actual. El
jugador mantiene su raiz fisica y sus grupos visual/cockpit; la fabrica no
implementa ni duplica fisica. `createVehicle({ role: "preview", ... })` permite
preparar un modelo de vista previa con el root visual de rival, sin construir
el cockpit del jugador.

Para seleccionar un coche, el garaje sigue llamando `player.setType(id)`;
ahora el ID se valida y sus datos vienen del catalogo. Para rivales se entrega
un `vehicleId` al factory; su seguimiento de spline y ritmo permanecen en
`main.js`. Los assets GLB se cargan una vez y se comparten mediante
`ResourceScope`; el factory acepta `vehicleModel` para usar una instancia
cargada y no es responsable de descargar recursos. El cargador actual sigue
validando el contrato especifico de `public/models/ferrari.glb`. Los futuros
formatos GLTF y modelos hibridos requieren su adaptador de carga y aplicacion
de transformaciones/roles semanticos antes de reemplazar ese modelo.

## Diagnóstico de publicación en GitHub Pages

Auditoría de solo lectura realizada el 28 de diciembre de 2026 (UTC-05:00).
No se cambiaron los ajustes de Pages ni se ejecutó una nueva publicación.

### Resultado

El workflow del proyecto compila correctamente con Vite y despliega el
artefacto `dist`, pero ese deployment no es el que estaba activo al consultar
el sitio. En paralelo, GitHub ejecutó el workflow dinámico
`pages-build-deployment`, construyó el repositorio con Jekyll y publicó ese
resultado. El HTML público coincide exactamente con el artefacto Jekyll, no
con el artefacto Vite.

La API de GitHub Pages (`GET /repos/18-anth/F1cars/pages`) no permitió leer
`build_type` ni `source` durante la auditoría. Por ello, la configuración
legacy de publicación desde rama se identifica por evidencia operativa: la
ejecución dinámica de Pages construyó con Jekyll desde `proyecto` y su
artefacto coincide con el sitio público. La carpeta raíz (`/`) es la
explicación respaldada por el contenido publicado; esos valores no se
confirmaron leyendo directamente los ajustes del repositorio.

### Workflows y deployments observados

- [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)
  es el workflow del proyecto. Construye con Vite, verifica los recursos de
  `dist`, sube ese directorio como artefacto `github-pages` y lo despliega.
- La ejecución [52422860795](https://github.com/18-anth/F1cars/actions/runs/52422860795)
  terminó correctamente en la rama `proyecto`, commit
  `f1cd7de43b50997af8d9ade5759c8be20661d1f5`. Sus jobs `build`
  (`162162904676`) y `deploy` (`162163276108`) tuvieron resultado `success`.
- GitHub también ejecutó el workflow generado
  [`pages-build-deployment`](https://github.com/18-anth/F1cars/actions/runs/52422858283).
  Su job de build ejecutó **Build with Jekyll** y su job de deploy terminó
  correctamente para el mismo commit.
- El deployment de Pages asociado al workflow dinámico (`8918759939`) quedó
  en estado `success` a las `01:11:13Z`. El deployment de Actions
  (`8918763456`) había terminado correctamente, pero luego quedó `inactive`
  a las `01:11:14Z`. Esto explica por qué un workflow verde no garantizaba
  que su artefacto fuera el contenido público activo.

El historial consultado también mostró una ejecución dinámica anterior
exitosa y otra cancelada. Un workflow antiguo, eliminado en el commit
auditado, llamado `enable-github-pages.yml`, contenía código para configurar
publicación legacy desde `gh-pages` y `/`; no se encontró evidencia de que
esa ejecución antigua se hubiera ejecutado. No debe tomarse como prueba de la
configuración actual.

### Artefactos y comparación de contenido

El artefacto `github-pages` de la ejecución `52422860795` tiene ID
`18102973852`, tamaño de **42.704.693 bytes**, y fue creado a las
`01:10:45Z`. Se inspeccionó en memoria, sin extraerlo al repositorio. Incluye
`index.html`, bundles Vite, `models/ferrari.glb` y los tres recursos Draco:

- `assets/index-BPQbH6Xi.js`
- `assets/index-CUP_2tL1.css`
- `models/ferrari.glb`
- `draco/draco_decoder.js`
- `draco/draco_decoder.wasm`
- `draco/draco_wasm_wrapper.js`

El workflow dinámico de Pages generó otro artefacto `github-pages`, ID
`18104126319`, de **43.639.208 bytes**. La comparación de los índices dio:

| Origen | Tamaño | SHA-256 | Referencias de script y CSS |
| --- | ---: | --- | --- |
| `dist/index.html` del artefacto Vite | 11.628 bytes | `c82d7babb23750f171d0c6a4a837c2d794d8d37128fd5046e79f1e9886ac2de6` | `./assets/index-BPQbH6Xi.js`, `./assets/index-CUP_2tL1.css` |
| [`index.html`](./index.html) del commit desplegado | 11.748 bytes | `b1f16296119c6508c5b73eb7a41b37f7e649356551196ca4b6bb7b449f991bed` | `./src/main.js`, `./styles.css` |
| HTML público y `index.html` del artefacto Jekyll | 11.573 bytes | `601d47520e9fe1c31414cb93afe1816e350ecec4a709bedeb0e2b405ae7e2c7d` | `./src/main.js`, `./styles.css` |

El HTML público coincide byte por byte con el índice del artefacto dinámico
de Jekyll. No coincide con `dist/index.html` ni con el archivo fuente del
repositorio.

### Verificación HTTP y causa del error

En la URL pública `https://18-anth.github.io/F1cars/` se observaron estas
respuestas:

- `src/main.js`, `src/physics/contact.js` y `styles.css`: **200**.
- Los bundles `assets/index-BPQbH6Xi.js` y `assets/index-CUP_2tL1.css` del
  artefacto Vite: **404**.
- `models/ferrari.glb` y los tres recursos Draco en sus rutas esperadas:
  **404**.
- Los mismos recursos bajo `/public/` devolvieron **200**. Esto concuerda con
  publicar el árbol fuente directamente: el manejo de `public/` de Vite, que
  los copia a la raíz de `dist`, no ocurrió en esa publicación.

El `src/main.js` público importa `three` como especificador desnudo. Al
publicar ese JavaScript fuente sin el bundle de Vite, el navegador no puede
resolver ese import y muestra `Failed to resolve module specifier "three"`.

La respuesta HTTP tenía cabeceras de caché (`Cache-Control: max-age=600` y
`Age` observado). Sin embargo, el HTML público coincide con el artefacto
Jekyll asociado al deployment activo; no hay evidencia de que la caché sea la
causa de que falten los bundles Vite.

### Recomendación y veredicto

La recomendación es configurar **Settings → Pages → Build and deployment →
Source: GitHub Actions**, para que Pages publique el artefacto `dist` del
workflow existente. No se identificó una necesidad de cambiar el código de
la aplicación para resolver esta discrepancia. Si se conserva la publicación
legacy desde rama, la rama/carpeta elegida debe contener el resultado
construido de Vite, no el árbol fuente.

**Veredicto de la auditoría:**

- Configuración de Pages incorrecta para el flujo de Vite: **respaldada por
  evidencia operativa**; no se pudieron leer directamente los ajustes API.
- Publicación sobrescrita por el workflow dinámico de Jekyll: **sí**.
- Deployment de Actions no activo: **sí**, figuraba como `inactive`.
- Discrepancia entre el artefacto Vite y el contenido servido: **sí**.
- Causa no determinada: **no**.

Este diagnóstico documenta el estado observado en la fecha de auditoría; no
implica que Pages se haya reconfigurado ni que se haya vuelto a desplegar.
