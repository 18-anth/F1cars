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
