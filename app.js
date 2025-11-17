// Global variables
let map;
let markers = [];
let tourGuides = [];
let filteredGuides = [];
let geocoder;
let infoWindow;
let activeFilters = {
    search: '',
    categories: new Set(),
    languages: new Set(),
    validity: new Set()
};

// Sri Lanka center coordinates
const SRI_LANKA_CENTER = { lat: 7.8731, lng: 80.7718 };

// Initialize map - called by Google Maps API
function initMap() {
    console.log('Initializing map...');

    map = new google.maps.Map(document.getElementById('map'), {
        center: SRI_LANKA_CENTER,
        zoom: 8,
        minZoom: 7,
        maxZoom: 18,
        mapTypeControl: true,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        styles: [
            {
                "elementType": "geometry",
                "stylers": [{"color": "#f5f5f5"}]
            },
            {
                "elementType": "labels.text.fill",
                "stylers": [{"color": "#616161"}]
            },
            {
                "featureType": "water",
                "elementType": "geometry",
                "stylers": [{"color": "#c9c9c9"}]
            },
            {
                "featureType": "poi.park",
                "elementType": "geometry",
                "stylers": [{"color": "#e5e5e5"}]
            }
        ]
    });

    geocoder = new google.maps.Geocoder();
    infoWindow = new google.maps.InfoWindow();

    console.log('Map initialized successfully');

    // Set up event listeners
    setupEventListeners();

    // Load CSV data
    loadTourGuidesData();
}

// Set up event listeners
function setupEventListeners() {
    // Search inputs
    document.getElementById('searchInput').addEventListener('input', handleSearch);
    document.getElementById('searchInputFS').addEventListener('input', handleSearch);

    // Buttons
    document.getElementById('refreshBtn').addEventListener('click', () => {
        loadTourGuidesData();
    });

    document.getElementById('resetFiltersBtn').addEventListener('click', resetFilters);
    document.getElementById('resetFiltersFS').addEventListener('click', resetFilters);

    // Fullscreen panel
    document.getElementById('closePanelBtn').addEventListener('click', () => {
        document.getElementById('fullscreenPanel').classList.remove('active');
    });

    // Listen for fullscreen changes
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
}

// Handle fullscreen changes
function handleFullscreenChange() {
    const fullscreenElement = document.fullscreenElement ||
                             document.webkitFullscreenElement ||
                             document.mozFullScreenElement;

    const fullscreenPanel = document.getElementById('fullscreenPanel');

    if (fullscreenElement) {
        fullscreenPanel.classList.add('active');
    } else {
        fullscreenPanel.classList.remove('active');
    }
}

// Load and parse CSV data
async function loadTourGuidesData() {
    try {
        showLoading();
        const response = await fetch('Sample_Data_20_National_Tour Guides - National_Tour Guides.csv');
        const csvText = await response.text();

        console.log('CSV loaded successfully');
        parseTourGuides(csvText);
    } catch (error) {
        console.error('Error loading CSV:', error);
        showError('Error loading tour guide data. Please refresh the page.');
    }
}

// Parse CSV data
function parseTourGuides(csvText) {
    const lines = csvText.split('\n');
    const guides = [];

    // Skip header row and parse data rows
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const values = parseCSVLine(line);

        if (values.length >= 9) {
            const guide = {
                name: values[0].trim(),
                image: values[1].trim(),
                category: values[2].trim(),
                language: values[3].trim(),
                phone: values[4].trim(),
                address: values[5].trim(),
                regNumber: values[6].trim(),
                email: values[7].trim(),
                validity: values[8].trim(),
                lat: null,
                lng: null
            };

            guides.push(guide);
        }
    }

    tourGuides = guides;
    console.log(`Parsed ${tourGuides.length} tour guides`);

    // Populate filters
    populateFilters();

    // Geocode addresses and display
    geocodeGuides();
}

// Parse CSV line handling commas within quotes
function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(current);
            current = '';
        } else {
            current += char;
        }
    }

    result.push(current);
    return result;
}

// Populate filter chips
function populateFilters() {
    const categories = new Set();
    const languages = new Set();
    const validityStatuses = new Set(['Valid', 'Expiring Soon', 'Expired']);

    tourGuides.forEach(guide => {
        if (guide.category) categories.add(guide.category);
        if (guide.language) {
            guide.language.split(',').forEach(lang => {
                languages.add(lang.trim());
            });
        }
    });

    // Populate category filters
    populateFilterChips('categoryFilters', Array.from(categories), 'categories');
    populateFilterChips('categoryFiltersFS', Array.from(categories), 'categories');

    // Populate language filters
    populateFilterChips('languageFilters', Array.from(languages).sort(), 'languages');
    populateFilterChips('languageFiltersFS', Array.from(languages).sort(), 'languages');

    // Populate validity filters
    populateFilterChips('validityFilters', Array.from(validityStatuses), 'validity');
    populateFilterChips('validityFiltersFS', Array.from(validityStatuses), 'validity');
}

// Populate filter chip elements
function populateFilterChips(containerId, items, filterType) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';

    items.forEach(item => {
        const chip = document.createElement('div');
        chip.className = 'filter-chip';
        chip.textContent = item;
        chip.dataset.filterType = filterType;
        chip.dataset.value = item;

        chip.addEventListener('click', () => {
            toggleFilter(filterType, item, chip);
        });

        container.appendChild(chip);
    });
}

// Toggle filter
function toggleFilter(filterType, value, chipElement) {
    const filterSet = activeFilters[filterType];

    if (filterSet.has(value)) {
        filterSet.delete(value);
        chipElement.classList.remove('active');
    } else {
        filterSet.add(value);
        chipElement.classList.add('active');
    }

    // Sync all filter chips with same value
    document.querySelectorAll(`[data-filter-type="${filterType}"][data-value="${value}"]`).forEach(chip => {
        if (filterSet.has(value)) {
            chip.classList.add('active');
        } else {
            chip.classList.remove('active');
        }
    });

    applyFilters();
}

// Handle search input
function handleSearch(event) {
    activeFilters.search = event.target.value.toLowerCase();

    // Sync both search inputs
    const searchValue = event.target.value;
    document.getElementById('searchInput').value = searchValue;
    document.getElementById('searchInputFS').value = searchValue;

    applyFilters();
}

// Reset all filters
function resetFilters() {
    activeFilters = {
        search: '',
        categories: new Set(),
        languages: new Set(),
        validity: new Set()
    };

    // Clear search inputs
    document.getElementById('searchInput').value = '';
    document.getElementById('searchInputFS').value = '';

    // Clear all active chips
    document.querySelectorAll('.filter-chip.active').forEach(chip => {
        chip.classList.remove('active');
    });

    applyFilters();
}

// Apply filters
function applyFilters() {
    filteredGuides = tourGuides.filter(guide => {
        // Search filter
        if (activeFilters.search) {
            const searchLower = activeFilters.search;
            const matchesSearch =
                guide.name.toLowerCase().includes(searchLower) ||
                guide.regNumber.toLowerCase().includes(searchLower) ||
                guide.language.toLowerCase().includes(searchLower) ||
                guide.address.toLowerCase().includes(searchLower) ||
                guide.email.toLowerCase().includes(searchLower);

            if (!matchesSearch) return false;
        }

        // Category filter
        if (activeFilters.categories.size > 0) {
            if (!activeFilters.categories.has(guide.category)) return false;
        }

        // Language filter
        if (activeFilters.languages.size > 0) {
            const guideLanguages = guide.language.split(',').map(l => l.trim());
            const hasMatchingLanguage = Array.from(activeFilters.languages).some(lang =>
                guideLanguages.includes(lang)
            );
            if (!hasMatchingLanguage) return false;
        }

        // Validity filter
        if (activeFilters.validity.size > 0) {
            const validityStatus = getValidityStatus(guide.validity);
            if (!activeFilters.validity.has(validityStatus)) return false;
        }

        return true;
    });

    displayGuides();
    displayMarkers();
    updateStats();
}

// Get validity status
function getValidityStatus(validityText) {
    const year = parseInt(validityText.match(/\d{4}/)?.[0]);
    if (!year) return 'Unknown';

    const currentYear = new Date().getFullYear();

    if (year < currentYear) return 'Expired';
    if (year === currentYear) return 'Expiring Soon';
    return 'Valid';
}

// Geocode all guide addresses
async function geocodeGuides() {
    const geocodePromises = tourGuides.map((guide, index) => {
        return new Promise((resolve) => {
            setTimeout(() => {
                geocoder.geocode({
                    address: guide.address + ', Sri Lanka',
                    componentRestrictions: { country: 'lk' }
                }, (results, status) => {
                    if (status === 'OK' && results[0]) {
                        guide.lat = results[0].geometry.location.lat();
                        guide.lng = results[0].geometry.location.lng();
                        console.log(`Geocoded: ${guide.name}`);
                    } else {
                        console.warn(`Failed to geocode: ${guide.name} - ${guide.address}`);
                    }
                    resolve();
                });
            }, index * 200); // 200ms delay between requests
        });
    });

    await Promise.all(geocodePromises);

    console.log('Geocoding complete');

    // Display guides
    filteredGuides = tourGuides;
    displayGuides();
    displayMarkers();
    updateStats();
}

// Display guide cards
function displayGuides() {
    const guidesList = document.getElementById('guidesList');

    if (filteredGuides.length === 0) {
        guidesList.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">=</div>
                <p>No tour guides found matching your criteria.</p>
            </div>
        `;
        return;
    }

    guidesList.innerHTML = '';

    filteredGuides.forEach((guide, index) => {
        const card = createGuideCard(guide, index);
        guidesList.appendChild(card);
    });
}

// Create guide card element
function createGuideCard(guide, index) {
    const card = document.createElement('div');
    card.className = 'guide-card';

    const validityStatus = getValidityStatus(guide.validity);
    const validityClass = validityStatus === 'Valid' ? 'valid' :
                         validityStatus === 'Expiring Soon' ? 'expiring' : 'expired';

    const languages = guide.language.split(',').map(lang =>
        `<span class="language-tag">${lang.trim()}</span>`
    ).join('');

    card.innerHTML = `
        <div class="guide-card-header">
            <img src="${guide.image}" alt="${guide.name}" class="guide-avatar"
                 onerror="this.src='https://via.placeholder.com/60x60?text=No+Image'">
            <div class="guide-info">
                <div class="guide-name">${guide.name}</div>
                <div class="guide-reg">Reg: ${guide.regNumber}</div>
                <span class="guide-category">${guide.category}</span>
            </div>
        </div>
        <div class="guide-details">
            <div class="detail-row">
                <span class="detail-icon">=Í</span>
                <span>${guide.address}</span>
            </div>
            <div class="detail-row">
                <span class="detail-icon">=Þ</span>
                <span><a href="tel:${guide.phone}">${guide.phone}</a></span>
            </div>
            <div class="detail-row">
                <span class="detail-icon">	</span>
                <span><a href="mailto:${guide.email}">${guide.email}</a></span>
            </div>
            <div class="languages">${languages}</div>
            <div class="validity ${validityClass}">${guide.validity}</div>
        </div>
    `;

    card.addEventListener('click', () => {
        if (guide.lat && guide.lng) {
            const marker = markers[index];
            if (marker) {
                map.panTo({ lat: guide.lat, lng: guide.lng });
                map.setZoom(12);
                showInfoWindow(marker, guide);
            }
        }
    });

    return card;
}

// Display markers on map
function displayMarkers() {
    // Clear existing markers
    markers.forEach(marker => marker.setMap(null));
    markers = [];

    filteredGuides.forEach((guide, index) => {
        if (guide.lat && guide.lng) {
            const marker = new google.maps.Marker({
                position: { lat: guide.lat, lng: guide.lng },
                map: map,
                title: guide.name,
                animation: google.maps.Animation.DROP
            });

            marker.addListener('click', () => {
                showInfoWindow(marker, guide);
            });

            markers.push(marker);
        }
    });

    // Fit map to show all markers
    if (markers.length > 0) {
        const bounds = new google.maps.LatLngBounds();
        markers.forEach(marker => {
            bounds.extend(marker.getPosition());
        });
        map.fitBounds(bounds);
    }
}

// Show info window for guide
function showInfoWindow(marker, guide) {
    const validityStatus = getValidityStatus(guide.validity);
    const validityClass = validityStatus === 'Valid' ? '#2e7d32' :
                         validityStatus === 'Expiring Soon' ? '#e65100' : '#c62828';

    const languages = guide.language.split(',').map(lang => lang.trim()).join(', ');

    const content = `
        <div style="max-width: 300px; font-family: Arial, sans-serif;">
            <h3 style="margin: 0 0 10px 0; color: #000000;">${guide.name}</h3>
            <img src="${guide.image}" alt="${guide.name}"
                 style="width: 100%; max-width: 200px; border-radius: 8px; margin-bottom: 10px;"
                 onerror="this.style.display='none'">
            <p style="margin: 5px 0;"><strong>Registration:</strong> ${guide.regNumber}</p>
            <p style="margin: 5px 0;"><strong>Category:</strong> ${guide.category}</p>
            <p style="margin: 5px 0;"><strong>Languages:</strong> ${languages}</p>
            <p style="margin: 5px 0;"><strong>Phone:</strong> <a href="tel:${guide.phone}">${guide.phone}</a></p>
            <p style="margin: 5px 0;"><strong>Email:</strong> <a href="mailto:${guide.email}">${guide.email}</a></p>
            <p style="margin: 5px 0;"><strong>Address:</strong> ${guide.address}</p>
            <p style="margin: 5px 0; font-size: 12px; color: ${validityClass}; font-weight: 600;">${guide.validity}</p>
        </div>
    `;

    infoWindow.setContent(content);
    infoWindow.open(map, marker);
}

// Update statistics
function updateStats() {
    document.getElementById('totalCount').textContent = tourGuides.length;
    document.getElementById('filteredCount').textContent = filteredGuides.length;
    document.getElementById('filteredCountFS').textContent = filteredGuides.length;
}

// Show loading state
function showLoading() {
    const guidesList = document.getElementById('guidesList');
    guidesList.innerHTML = `
        <div class="loading">
            <div class="spinner"></div>
            <p>Loading tour guides data...</p>
        </div>
    `;
}

// Show error state
function showError(message) {
    const guidesList = document.getElementById('guidesList');
    guidesList.innerHTML = `
        <div class="empty-state">
            <div class="empty-state-icon"> </div>
            <p style="color: #c62828;">${message}</p>
        </div>
    `;
}

// Make initMap available globally
window.initMap = initMap;
