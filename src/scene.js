import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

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
    isMobile ? Math.min(window.devicePixelRatio, 1.0) : Math.min(window.devicePixelRatio, 2)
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
  renderer.shadowMap.enabled = !isMobile; // Disable dynamic shadow map on mobile to free VRAM
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  // WebGL Context Lost Guard (shows friendly reload overlay instead of silent black screen)
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    const overlay = document.getElementById('webgl-lost-overlay');
    if (overlay) overlay.classList.remove('hidden');
  });

  const sun = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 38); // 38° afternoon elevation
  const theta = THREE.MathUtils.degToRad(128);
  sun.setFromSphericalCoords(1, phi, theta);

  if (isMobile) {
    // Lightweight sky background on mobile (avoids heavy PMREM + Sky shader VRAM spike on iOS Safari)
    scene.background = new THREE.Color(0x9ec5e8);
  } else {
    // Procedural Physically-Based Hong Kong Sky (Desktop Ultra Quality)
    const sky = new Sky();
    sky.scale.setScalar(500);
    scene.add(sky);

    const skyUniforms = sky.material.uniforms;
    skyUniforms['turbidity'].value = 5.0;
    skyUniforms['rayleigh'].value = 1.6;
    skyUniforms['mieCoefficient'].value = 0.005;
    skyUniforms['mieDirectionalG'].value = 0.8;
    skyUniforms['sunPosition'].value.copy(sun);

    // PMREM Environment Map (tries HDRI first, falls back to procedural Sky PMREM)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();

    const externalHDRI = await modelLoader.tryLoadHDRI(`${import.meta.env.BASE_URL}models/sky_hk.hdr`);
    if (externalHDRI) {
      scene.environment = pmremGenerator.fromEquirectangular(externalHDRI).texture;
      externalHDRI.dispose();
    } else {
      const envScene = new THREE.Scene();
      const envSky = new Sky();
      envSky.scale.setScalar(100);
      envSky.material.uniforms['turbidity'].value = 5.0;
      envSky.material.uniforms['rayleigh'].value = 1.6;
      envSky.material.uniforms['mieCoefficient'].value = 0.005;
      envSky.material.uniforms['mieDirectionalG'].value = 0.8;
      envSky.material.uniforms['sunPosition'].value.copy(sun);
      envScene.add(envSky);
      scene.environment = pmremGenerator.fromScene(envScene, 0.04).texture;
    }
    scene.environmentIntensity = 0.55;
    pmremGenerator.dispose();
  }

  // Balanced Natural Daylight Rig (compensates for skipped PMREM IBL on mobile/iPad so brightness matches Desktop!)
  const hemiLight = new THREE.HemisphereLight(
    isMobile ? 0xd9ecff : 0xbdd4eb,
    isMobile ? 0x8e9296 : 0x4d5156,
    isMobile ? 1.08 : 0.44
  );
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1dc, isMobile ? 2.65 : 2.45);
  sunLight.position.copy(sun).multiplyScalar(125);
  sunLight.castShadow = !isMobile;
  const shadowRes = isMobile ? 512 : 4096;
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

  // Gentle cool sky bounce from opposite side (boosted on mobile/iPad to brighten shadow faces)
  const fillLight = new THREE.DirectionalLight(0xc4ddfa, isMobile ? 0.65 : 0.22);
  fillLight.position.set(-75, 32, -65);
  scene.add(fillLight);

  // Soft interior atrium warm-white skylight fill
  const atriumLight = new THREE.PointLight(0xfff4e2, 12, 28, 1.6);
  atriumLight.position.set(-8, 11.5, 1);
  scene.add(atriumLight);

  // Realistic Urban Surroundings: Curved On Muk Lane Road, Sidewalks & Shek Mun Context
  addUrbanSurroundings(scene);

  const onResize = () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };
  window.addEventListener('resize', onResize);

  return { scene, camera, renderer, sunLight, dispose: () => window.removeEventListener('resize', onResize) };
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
