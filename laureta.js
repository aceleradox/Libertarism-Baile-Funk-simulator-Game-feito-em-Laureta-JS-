import * as THREE from 'three';
export let config = { graphics: { pixelRatio: 1.0, shadows: true, antialias: true, renderDistance: 4, fog: true } };

export async function initLaureta() {
    try { 
        const res = await fetch('laureta.sub15'); 
        if (res.ok) config = await res.json(); 
    } catch(e) {}

    const scene = new THREE.Scene(); 
    scene.background = new THREE.Color(0x87CEEB);
    if (config.graphics.fog) scene.fog = new THREE.Fog(0x87CEEB, 10, config.graphics.renderDistance * 16);
    
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 300);
    const renderer = new THREE.WebGLRenderer({ antialias: config.graphics.antialias, powerPreference: "low-power" });
    
    renderer.setSize(window.innerWidth, window.innerHeight); 
    renderer.setPixelRatio(config.graphics.pixelRatio);
    renderer.shadowMap.enabled = config.graphics.shadows;
    document.body.appendChild(renderer.domElement);
    
    const ambient = new THREE.AmbientLight(0xffffff, 0.6); scene.add(ambient);
    const sun = new THREE.DirectionalLight(0xffffff, 0.8); sun.position.set(10, 20, 10); sun.castShadow = true; scene.add(sun);

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    return { scene, camera, renderer };
}