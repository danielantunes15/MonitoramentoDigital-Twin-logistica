// Configuração inicial
const CENTER_COORD = [-17.99835497885011, -39.86474977556449];

// Estilo do mapa claro
const mapStyle = {
    version: 8,
    sources: {},
    layers: [
        {
            id: 'background',
            type: 'background',
            paint: {
                'background-color': '#f8fafc'
            }
        }
    ]
};

// Rotas das estradas na região de Caravelas (Pontos guia)
const ROADS = [
    {
        name: 'BR-101',
        color: '#4361ee',
        points: [
            [-17.8900, -39.7500],
            [-17.9100, -39.7800],
            [-17.9350, -39.8050],
            [-17.9600, -39.8300],
            [-17.9850, -39.8550],
            [-18.0100, -39.8800],
            [-18.0350, -39.9050]
        ]
    },
    {
        name: 'Estrada do Porto',
        color: '#4cc9f0',
        points: [
            [-17.9800, -39.8300],
            [-17.9850, -39.8400],
            [-17.9920, -39.8500],
            [-18.0000, -39.8600],
            [-18.0080, -39.8700]
        ]
    },
    {
        name: 'Acesso Norte',
        color: '#f72585',
        points: [
            [-17.9400, -39.8200],
            [-17.9520, -39.8320],
            [-17.9650, -39.8450],
            [-17.9780, -39.8580],
            [-17.9910, -39.8710]
        ]
    },
    {
        name: 'Rodovia Costeira',
        color: '#7209b7',
        points: [
            [-17.9200, -39.7900],
            [-17.9380, -39.8080],
            [-17.9560, -39.8260],
            [-17.9740, -39.8440],
            [-17.9920, -39.8620]
        ]
    }
];

// Dados dos caminhões
const TRUCKS = [
    { id: 'T001', name: 'Expresso Sul', color: '#4361ee', route: 0, speed: 68, fuel: 82, status: 'active' },
    { id: 'T002', name: 'Transporte Norte', color: '#4cc9f0', route: 1, speed: 72, fuel: 45, status: 'active' },
    { id: 'T003', name: 'Logística Leste', color: '#f72585', route: 2, speed: 58, fuel: 91, status: 'active' },
    { id: 'T004', name: 'Carga Rápida', color: '#7209b7', route: 3, speed: 81, fuel: 34, status: 'active' },
    { id: 'T005', name: 'Transportadora Oeste', color: '#fb8500', route: 0, speed: 45, fuel: 67, status: 'active' },
    { id: 'T006', name: 'Expresso BR', color: '#023e8a', route: 1, speed: 55, fuel: 73, status: 'active' }
];

let map;
let trucks = [];
let simulationInterval;
let isSimulating = true;
let totalDistance = 127;

// Função NOVA: Busca a rota real na estrada usando OSRM (Gratuito e sem chave)
async function getRealRouteFromOSRM(points) {
    // O OSRM espera longitude, latitude
    const coordinatesString = points.map(p => `${p[1]},${p[0]}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordinatesString}?overview=full&geometries=geojson`;
    
    try {
        const response = await fetch(url);
        const data = await response.json();
        
        // Verifica se a API retornou rotas válidas
        if (data && data.routes && data.routes.length > 0) {
            // Mapeia de volta para latitude, longitude para o Leaflet
            return data.routes[0].geometry.coordinates.map(coord => [coord[1], coord[0]]);
        }
        return points; // Se algo der errado, usa as retas originais
    } catch (error) {
        console.error("Erro ao buscar rota real:", error);
        return points; // Fallback para as retas originais
    }
}

// Inicialização (Agora assíncrona para esperar as rotas)
async function initMap() {
    // Criar mapa com tile layer claro
    map = L.map('map', {
        center: CENTER_COORD,
        zoom: 13,
        zoomControl: true,
        fadeAnimation: true,
        zoomAnimation: true,
        markerZoomAnimation: true
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, &copy; CartoDB',
        subdomains: 'abcd',
        maxZoom: 20,
        minZoom: 10
    }).addTo(map);

    // Adicionar alguns pontos de interesse (prédios/estruturas)
    addLandmarks();

    addAlert('🔄 Buscando malha viária real...', 'info');

    // Substituir nossos pontos guia pelas rotas exatas de asfalto do OSRM
    for (let i = 0; i < ROADS.length; i++) {
        const realPoints = await getRealRouteFromOSRM(ROADS[i].points);
        ROADS[i].points = realPoints;
    }

    // Desenhar rotas no mapa
    drawRoutes();

    // Criar caminhões nas novas rotas
    createTrucks();

    // Atualizar hora
    updateTime();
    setInterval(updateTime, 1000);

    // Iniciar simulação
    startSimulation();

    // Adicionar alertas iniciais
    addAlert('🛣️ Rotas alinhadas com as rodovias', 'info');
    addAlert('🚚 Sistema Digital Twin iniciado', 'info');
    addAlert('📊 Monitorando 6 caminhões em Caravelas', 'info');
}

// Adicionar landmarks (prédios, indústrias, etc)
function addLandmarks() {
    const landmarks = [
        { pos: [-17.9850, -39.8600], name: 'Porto de Caravelas', type: 'industry' },
        { pos: [-17.9700, -39.8400], name: 'Centro de Distribuição', type: 'warehouse' },
        { pos: [-17.9950, -39.8750], name: 'Terminal de Cargas', type: 'terminal' },
        { pos: [-17.9550, -39.8250], name: 'Posto da Polícia', type: 'security' }
    ];

    landmarks.forEach(landmark => {
        const icon = L.divIcon({
            className: 'landmark-marker',
            html: `<i class="fas fa-building" style="color: #64748b; font-size: 18px; opacity: 0.7;"></i>`,
            iconSize: [18, 18],
            iconAnchor: [9, 9]
        });
        
        L.marker(landmark.pos, { icon }).addTo(map)
            .bindPopup(`<b>${landmark.name}</b>`);
    });
}

// Desenhar rotas no mapa (Modificado para não poluir com milhares de circleMarkers)
function drawRoutes() {
    ROADS.forEach((road) => {
        // Apenas a linha principal da rota, pois agora temos centenas de pontos graças ao OSRM
        L.polyline(road.points, {
            color: road.color,
            weight: 4,
            opacity: 0.7,
            lineCap: 'round',
            lineJoin: 'round',
            className: 'route-line'
        }).addTo(map);
    });
}

// Criar caminhões
function createTrucks() {
    TRUCKS.forEach((truckData) => {
        const route = ROADS[truckData.route];
        const pointIndex = Math.floor(Math.random() * (route.points.length - 1));
        const startPoint = route.points[pointIndex];
        
        const truckIcon = L.divIcon({
            className: 'truck-marker',
            html: `<i class="fas fa-truck" style="color: ${truckData.color}; text-shadow: 0 2px 4px rgba(0,0,0,0.2);"></i>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
            popupAnchor: [0, -15]
        });

        const marker = L.marker(startPoint, {
            icon: truckIcon,
            zIndexOffset: 1000,
            riseOnHover: true
        }).addTo(map);

        marker.bindPopup(`
            <div style="font-family: system-ui, sans-serif; padding: 12px; min-width: 200px;">
                <h4 style="margin: 0 0 10px 0; color: ${truckData.color}; font-size: 16px; border-bottom: 2px solid ${truckData.color}; padding-bottom: 5px;">
                    ${truckData.name}
                </h4>
                <p style="margin: 5px 0; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-id-card" style="color: #64748b; width: 16px;"></i>
                    <span>${truckData.id}</span>
                </p>
                <p style="margin: 5px 0; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-road" style="color: #64748b; width: 16px;"></i>
                    <span>${route.name}</span>
                </p>
                <p style="margin: 5px 0; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-tachometer-alt" style="color: #64748b; width: 16px;"></i>
                    <span><strong id="speed-${truckData.id}">${truckData.speed}</strong> km/h</span>
                </p>
                <p style="margin: 5px 0; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-gas-pump" style="color: #64748b; width: 16px;"></i>
                    <span>${truckData.fuel}%</span>
                </p>
                <div style="margin-top: 10px; background: #e2e8f0; height: 4px; border-radius: 2px;">
                    <div style="width: ${truckData.fuel}%; background: ${truckData.color}; height: 100%; border-radius: 2px;"></div>
                </div>
            </div>
        `);

        trucks.push({
            ...truckData,
            marker,
            currentPointIndex: pointIndex,
            nextPointIndex: pointIndex + 1,
            progress: 0,
            lat: startPoint[0],
            lng: startPoint[1],
            route: route
        });
    });

    updateFleetList();
}

// Mover caminhões (Lógica atualizada para cálculo de distância física com a densidade do OSRM)
function moveTrucks() {
    trucks.forEach(truck => {
        const route = truck.route;
        const points = route.points;
        
        let start = points[truck.currentPointIndex];
        let end = points[truck.nextPointIndex];
        
        if (start && end) {
            // Distância do trecho atual em KM
            const segmentDistanceKm = calculateDistance(start, end);
            
            // O quanto o caminhão deve andar neste tick de simulação
            // Velocidade em km/h convertida para km/s. Multiplicado por 30x para dar velocidade de simulação visível.
            const distancePerTick = (truck.speed / 3600) * 30; 
            
            // Avanço no progresso baseado na matemática de distância real
            if (segmentDistanceKm > 0) {
                truck.progress += distancePerTick / segmentDistanceKm;
            } else {
                truck.progress = 1; // Previne divisão por zero
            }
            
            // Mudança para a próxima micro-coordenada da rodovia
            if (truck.progress >= 1) {
                truck.progress = 0;
                truck.currentPointIndex = truck.nextPointIndex;
                truck.nextPointIndex = (truck.nextPointIndex + 1) % points.length;
                
                if (truck.nextPointIndex === 0) {
                    truck.currentPointIndex = 0;
                    truck.nextPointIndex = 1;
                }
                
                start = points[truck.currentPointIndex];
                end = points[truck.nextPointIndex];
            }

            if (start && end) {
                // Interpolação no mini trecho
                truck.lat = start[0] + (end[0] - start[0]) * truck.progress;
                truck.lng = start[1] + (end[1] - start[1]) * truck.progress;
                
                truck.marker.setLatLng([truck.lat, truck.lng]);
                
                // Variar velocidade realisticamente
                if (Math.random() < 0.02) {
                    truck.speed += (Math.random() - 0.5) * 8;
                    truck.speed = Math.max(40, Math.min(90, Math.round(truck.speed)));
                    
                    // Atualiza velocidade no popup se estiver aberto
                    const speedEl = document.getElementById(`speed-${truck.id}`);
                    if (speedEl) speedEl.textContent = truck.speed;
                }

                // Incremento nas estatísticas
                if (truck.speed > 0) {
                    totalDistance += distancePerTick;
                }
            }
        }
    });

    updateStats();
    updateFleetList();
}

// Calcular distância real entre dois pontos (em km) usando fórmula de Haversine
function calculateDistance(point1, point2) {
    const R = 6371; 
    const lat1 = point1[0] * Math.PI / 180;
    const lat2 = point2[0] * Math.PI / 180;
    const dlat = (point2[0] - point1[0]) * Math.PI / 180;
    const dlng = (point2[1] - point1[1]) * Math.PI / 180;

    const a = Math.sin(dlat/2) * Math.sin(dlat/2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(dlng/2) * Math.sin(dlng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// Atualizar estatísticas do dashboard
function updateStats() {
    const activeTrucks = trucks.filter(t => t.status === 'active').length;
    const avgSpeed = Math.round(trucks.reduce((acc, t) => acc + t.speed, 0) / trucks.length);
    
    document.getElementById('totalTrucks').textContent = activeTrucks;
    document.getElementById('avgSpeed').textContent = avgSpeed;
    document.getElementById('totalDistance').textContent = Math.round(totalDistance);
}

// Atualizar lista da frota lateral
function updateFleetList() {
    const listElement = document.getElementById('fleetList');
    listElement.innerHTML = '';

    trucks.forEach(truck => {
        const item = document.createElement('div');
        item.className = 'fleet-item';
        item.onclick = () => focusTruck(truck);

        const truckIcon = truck.speed > 0 ? 'fa-truck' : 'fa-truck-parking';
        
        item.innerHTML = `
            <div class="fleet-icon" style="background: ${truck.color}15;">
                <i class="fas ${truckIcon}" style="color: ${truck.color};"></i>
            </div>
            <div class="fleet-info">
                <div class="fleet-name">${truck.name}</div>
                <div class="fleet-route">
                    <i class="fas fa-road"></i> ${truck.route.name}
                </div>
            </div>
            <div class="fleet-speed">
                ${Math.round(truck.speed)} <small>km/h</small>
            </div>
        `;

        listElement.appendChild(item);
    });
}

// Focar mapa num caminhão específico
function focusTruck(truck) {
    map.setView([truck.lat, truck.lng], 16);
    truck.marker.openPopup();
    
    document.querySelectorAll('.fleet-item').forEach(item => {
        item.classList.remove('active');
    });
    event.currentTarget.classList.add('active');
    
    addAlert(`👁️ Visualizando: ${truck.name}`, 'info');
}

// Adicionar alertas dinâmicos
function addAlert(message, type = 'info') {
    const alertsList = document.getElementById('alertsList');
    const alertItem = document.createElement('div');
    alertItem.className = 'alert-item';
    
    const time = new Date().toLocaleTimeString('pt-BR', { 
        hour: '2-digit', 
        minute: '2-digit',
        second: '2-digit'
    });

    let iconColor = type === 'info' ? '#4cc9f0' : (type === 'success' ? '#06d6a0' : '#f72585');

    alertItem.innerHTML = `
        <i class="fas ${type === 'info' ? 'fa-info-circle' : 'fa-check-circle'}" 
           style="color: ${iconColor};"></i>
        <span>${message}</span>
        <span class="alert-time">${time}</span>
    `;

    alertsList.insertBefore(alertItem, alertsList.firstChild);

    while (alertsList.children.length > 5) {
        alertsList.removeChild(alertsList.lastChild);
    }
}

// Atualizar relógio no cabeçalho
function updateTime() {
    const now = new Date();
    document.getElementById('currentTime').textContent = 
        now.toLocaleTimeString('pt-BR', { 
            hour: '2-digit', 
            minute: '2-digit',
            second: '2-digit'
        });
}

// Iniciar Motor do simulador
function startSimulation() {
    if (simulationInterval) clearInterval(simulationInterval);
    simulationInterval = setInterval(() => {
        moveTrucks();
        
        if (Math.random() < 0.03) {
            const randomTruck = trucks[Math.floor(Math.random() * trucks.length)];
            const events = [
                `🚛 ${randomTruck.name} registrou telemetria`,
                `⛽ ${randomTruck.name} alterou modo de condução`,
                `📍 ${randomTruck.name} cruzou via principal`,
                `📦 ${randomTruck.name} em trajeto otimizado`
            ];
            addAlert(events[Math.floor(Math.random() * events.length)]);
        }
    }, 1000);
}

// Pausar/Despausar simulador
function toggleSimulation() {
    const btn = document.getElementById('simulationBtn');
    
    if (isSimulating) {
        clearInterval(simulationInterval);
        btn.innerHTML = '<i class="fas fa-play"></i>';
        isSimulating = false;
        addAlert('⏸️ Simulação pausada', 'info');
    } else {
        startSimulation();
        btn.innerHTML = '<i class="fas fa-pause"></i>';
        isSimulating = true;
        addAlert('▶️ Simulação retomada', 'info');
    }
}

// Inicializar quando a página carregar
window.onload = () => {
    initMap();
    updateStats();
};