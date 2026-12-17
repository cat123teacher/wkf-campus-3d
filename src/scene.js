import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function isMobileDevice() {
  const ua = navigator.userAgent || '';
  // iPadOS 13+ spoofs MacIntel in UA & has width > 900px in landscape! Detect via maxTouchPoints > 1
  const isIPadOS =
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return (
    window.innerWidth <= 900 ||
    isIPadOS ||
    isCoarsePointer ||
    /Android|iPhone|iPad|iPod/i.test(ua)
  );
}

/**
 * Photorealistic Scene, Balanced Exposure (0.92), High-Res Shadows (Desktop) /
 * Memory-Safe High-FPS Mode (Mobile), Hong Kong Daylight Rig & Curved Urban Surroundings.
 */
export async function createCampusScene(container, modelLoader) {
  const isMobile = isMobileDevice();
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc7d6e4, 0.0014);

  const camera = new THREE.PerspectiveCamera(
    50,
    container.clientWidth / container.clientHeight,
    0.25,
    650
  );
  camera.position.set(-8, 6.5, 48);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isMobile, // Disable MSAA on mobile to save GPU memory & prevent Safari OOM
    powerPreference: isMobile ? 'default' : 'high-performance',
  });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(
    isMobile ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2)
  );
  renderer.debug.checkShaderErrors = !isMobile; // Prevents iOS/iPadOS Safari null shader log crash
  // Extra safety guard: ensure getShaderInfoLog / getProgramInfoLog never return null to Three.js .trim()
  const gl = renderer.getContext();
  if (gl) {
    const origShaderLog = gl.getShaderInfoLog.bind(gl);
    const origProgramLog = gl.getProgramInfoLog.bind(gl);
    gl.getShaderInfoLog = (s) => origShaderLog(s) || '';
    gl.getProgramInfoLog = (p) => origProgramLog(p) || '';
  }
  renderer.shadowMap.enabled = !isMobile; // Standard mode on mobile disables shadow map to keep 60 FPS
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  // WebGL Context Lost Guard (shows friendly reload overlay instead of silent black screen)
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    const overlay = document.getElementById('webgl-lost-overlay');
    if (overlay) overlay.classList.remove('hidden');
  });

  const sun = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 40); // Bright clear Hong Kong sun elevation
  const theta = THREE.MathUtils.degToRad(130);
  sun.setFromSphericalCoords(1, phi, theta);

  // Lightweight Gradient Sky Dome (horizon soft sky blue -> zenith crisp azure, synced with weatherSystem!)
  const skyUniforms = {
    uHorizonColor: { value: new THREE.Color(0xd7ecff) },
    uZenithColor: { value: new THREE.Color(0x5ea6e8) },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(420, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizonColor;
        uniform vec3 uZenithColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.58));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);
  scene.background = new THREE.Color(0x9ac8f0);

  // Lightweight Global IBL Reflection Map via PMREM + RoomEnvironment (works on BOTH Desktop & Mobile!)
  try {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environmentIntensity = 0.75;
    roomEnv.dispose();
    pmremGenerator.dispose();
  } catch {
    // Gracefully continue if PMREM unavailable on very old WebGL devices
  }

  // Warm/Cool Architectural Daylight Rig (Clear Sky Blue above + Warm Cream Bounce below!)
  const hemiLight = new THREE.HemisphereLight(0xbfe0ff, 0xe6d5be, 1.02);
  hemiLight.position.set(0, 65, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
  sunLight.position.copy(sun).multiplyScalar(125);
  sunLight.castShadow = !isMobile;
  const shadowRes = 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 290;
  const d = 82;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.022;
  scene.add(sunLight);

  // Gentle cool sky bounce from opposite side to keep shaded facades crisp & readable
  const fillLight = new THREE.DirectionalLight(0xd4e8ff, 0.38);
  fillLight.position.set(-75, 34, -65);
  scene.add(fillLight);

  // Runtime Quality Mode Switcher ('standard' = Mobile 60 FPS | 'cinema' = Desktop 2K Soft Shadows)
  let currentQuality = isMobile ? 'standard' : 'cinema';
  const setQualityMode = (mode) => {
    currentQuality = mode === 'cinema' ? 'cinema' : 'standard';
    const isCinema = currentQuality === 'cinema';
    renderer.shadowMap.enabled = isCinema;
    sunLight.castShadow = isCinema;
    renderer.setPixelRatio(
      isCinema ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.25)
    );
    renderer.shadowMap.needsUpdate = true;
    return currentQuality;
  };

  // Realistic Urban Surroundings: Curved On Muk Lane Road, Sidewalks & Shek Mun Context
  addUrbanSurroundings(scene);

  const onResize = () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };
  window.addEventListener('resize', onResize);

  return {
    scene,
    camera,
    renderer,
    sunLight,
    skyDome,
    setQualityMode,
    getQualityMode: () => currentQuality,
    dispose: () => window.removeEventListener('resize', onResize),
  };
}

function addUrbanSurroundings(scene) {
  const surroundGroup = new THREE.Group();
  surroundGroup.name = 'UrbanSurroundings';

  // Grounded urban terrain base (natural muted earth/paving tone instead of bright grey)
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(560, 560),
    new THREE.MeshStandardMaterial({ color: 0x5c635c, roughness: 0.96, metalness: 0 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.14;
  outerGround.receiveShadow = true;
  surroundGroup.add(outerGround);

  // Curved Dark Asphalt Road (安睦里 On Muk Lane) sweeping around South & West of the campus
  const roadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(95, 0, 52),
    new THREE.Vector3(30, 0, 52),
    new THREE.Vector3(-26, 0, 52),
    new THREE.Vector3(-58, 0, 44),
    new THREE.Vector3(-72, 0, 18),
    new THREE.Vector3(-74, 0, -22),
    new THREE.Vector3(-68, 0, -72),
  ]);

  const buildRibbonMesh = (curve, halfWidth, yPos, material, segments = 72) => {
    const pts = curve.getSpacedPoints(segments);
    const positions = [];
    const indices = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const tan = curve.getTangentAt(i / segments).normalize();
      const nx = -tan.z;
      const nz = tan.x;
      positions.push(p.x - nx * halfWidth, yPos, p.z - nz * halfWidth);
      positions.push(p.x + nx * halfWidth, yPos, p.z + nz * halfWidth);
      if (i < pts.length - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  };

  // Concrete sidewalks flanking the curved road
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x9b9a94, roughness: 0.9 });
  surroundGroup.add(buildRibbonMesh(roadCurve, 9.2, -0.04, sidewalkMat));

  // Dark weathered asphalt carriageway
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.92, metalness: 0.04 });
  surroundGroup.add(buildRibbonMesh(roadCurve, 6.2, 0.01, asphaltMat));

  // Center dashed white road markings along the curve
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xdadcd8, roughness: 0.85 });
  const dashSamples = 44;
  for (let i = 0; i < dashSamples; i += 2) {
    const t = i / dashSamples;
    const p = roadCurve.getPointAt(t);
    const tan = roadCurve.getTangentAt(t);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 3.2), dashMat);
    dash.position.set(p.x, 0.03, p.z);
    dash.rotation.y = Math.atan2(tan.x, tan.z);
    surroundGroup.add(dash);
  }

  // Subtle pedestrian crosswalk near main gate (South entrance)
  for (let i = -3; i <= 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.03, 4.4), dashMat);
    stripe.position.set(-8 + i * 1.25, 0.03, 52.0);
    surroundGroup.add(stripe);
  }

  // Surrounding Shek Mun Estate / ICS urban building blocks (muted realistic concrete + window bands)
  const urbanWallMat = new THREE.MeshStandardMaterial({ color: 0xb5b9be, roughness: 0.85 });
  const urbanRoofMat = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.9 });
  const distantBlocks = [
    [-108, 18, -70, 28, 36, 22],
    [-46, 26, -96, 30, 52, 22],
    [22, 32, -98, 32, 64, 24],
    [94, 24, -58, 24, 48, 28],
    [102, 18, 24, 22, 36, 32],
    [-104, 16, 32, 24, 32, 26],
  ];
  for (const [x, y, z, w, h, d] of distantBlocks) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), urbanWallMat);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    surroundGroup.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.6, d - 0.6), urbanRoofMat);
    cap.position.set(x, h + 0.1, z);
    surroundGroup.add(cap);
  }

  scene.add(surroundGroup);
}
