document.addEventListener('DOMContentLoaded', () => {
    const cityInput = document.getElementById('city-input');
    const searchBtn = document.getElementById('search-btn');
    const locationBtn = document.getElementById('location-btn');
    const weatherCard = document.getElementById('weather-card');
    const errorMessage = document.getElementById('error-message');
    const loading = document.getElementById('loading');

    // UI Elements
    const locationName = document.getElementById('location-name');
    const localTimeEle = document.getElementById('local-time');
    const weatherIconEle = document.getElementById('weather-icon');
    const tempValue = document.getElementById('temp-value');
    const weatherConditionEle = document.getElementById('weather-condition');
    const windSpeedEle = document.getElementById('wind-speed');
    const windDirEle = document.getElementById('wind-dir');

    // New Container Elements
    const forecastContainer = document.getElementById('forecast-container');
    const forecastRow = document.getElementById('forecast-row');
    const chartContainer = document.getElementById('chart-container');
    const mapWrapper = document.getElementById('map-wrapper');
    const ctx = document.getElementById('hourly-chart').getContext('2d');

    let weatherChart = null;
    let map = null;
    let mapMarker = null;

    searchBtn.addEventListener('click', handleSearch);
    locationBtn.addEventListener('click', handleLocation);
    cityInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });

    async function handleLocation() {
        if (!navigator.geolocation) {
            showError("Geolocation is not supported by your browser");
            return;
        }

        showLoading();
        navigator.geolocation.getCurrentPosition(async (position) => {
            const { latitude, longitude } = position.coords;

            try {
                // 1. Get Weather (including hourly and daily data)
                const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true&hourly=temperature_2m,precipitation_probability&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=auto`;
                const weatherRes = await fetch(weatherUrl);
                const weatherData = await weatherRes.json();

                if (!weatherData.current_weather) {
                    throw new Error("Weather data unavailable");
                }

                // 2. Reverse Geocode using OpenStreetMap (Nominatim) for accurate village/city level data
                const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`;
                const geoRes = await fetch(geoUrl, {
                    headers: {
                        'Accept-Language': 'en'
                    }
                });
                const geoData = await geoRes.json();

                let name = "Current Location";
                let country = "";

                if (geoData && geoData.address) {
                    // Try to get the most specific location name (village, town, city, etc.)
                    name = geoData.address.village || geoData.address.town || geoData.address.city || geoData.address.suburb || geoData.address.county || "Current Location";
                    country = geoData.address.country || "";
                }

                updateUI(name, country, weatherData, latitude, longitude);
                cityInput.value = name; // Auto-fill the input with the location

            } catch (error) {
                showError("Unable to get local weather");
            }
        }, () => {
            showError("Unable to retrieve your location (Permission denied)");
        });
    }

    async function handleSearch() {
        const city = cityInput.value.trim();
        if (!city) return;

        showLoading();

        try {
            // 1. Get Coordinates using OpenStreetMap Nominatim for better Village search
            const geoUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`;
            const geoRes = await fetch(geoUrl, {
                headers: {
                    'Accept-Language': 'en'
                }
            });
            const geoData = await geoRes.json();

            if (!geoData || geoData.length === 0) {
                throw new Error("Location not found");
            }

            const latitude = geoData[0].lat;
            const longitude = geoData[0].lon;

            // Extract a clean name from the display name string
            const nameParts = geoData[0].display_name.split(',');
            const name = nameParts[0].trim();
            const country = nameParts.length > 1 ? nameParts[nameParts.length - 1].trim() : "";

            // 2. Get Weather (including hourly and daily data)
            const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true&hourly=temperature_2m,precipitation_probability&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=auto`;
            const weatherRes = await fetch(weatherUrl);
            const weatherData = await weatherRes.json();

            if (!weatherData.current_weather) {
                throw new Error("Weather data unavailable");
            }

            updateUI(name, country, weatherData, latitude, longitude);

        } catch (error) {
            showError(error.message);
        }
    }

    function updateUI(name, country, data, lat, lon) {
        hideLoading();
        errorMessage.style.display = 'none';

        const current = data.current_weather;

        locationName.textContent = `${name}, ${country || ''}`;

        // Format time
        const timeStr = current.time.replace('T', ' ');
        localTimeEle.textContent = timeStr;

        tempValue.textContent = Math.round(current.temperature);
        windSpeedEle.textContent = `${current.windspeed} km/h`;
        windDirEle.textContent = `${current.winddirection}°`;

        const { icon, text } = getWeatherCodeDetails(current.weathercode);
        weatherIconEle.textContent = icon;
        weatherConditionEle.textContent = text;

        weatherCard.style.display = 'flex';

        // Render extra features
        renderForecast(data.daily);
        forecastContainer.style.display = 'block';

        renderChart(data.hourly, current.time);
        chartContainer.style.display = 'block';

        renderMap(lat, lon);
        mapWrapper.style.display = 'block';
    }

    function renderForecast(daily) {
        if (!daily) return;
        forecastRow.innerHTML = '';

        // Show up to 5 days
        for (let i = 0; i < 5 && i < daily.time.length; i++) {
            const dateStr = daily.time[i];
            const maxTemp = Math.round(daily.temperature_2m_max[i]);
            const minTemp = Math.round(daily.temperature_2m_min[i]);
            const code = daily.weathercode[i];
            const { icon } = getWeatherCodeDetails(code);

            const dateObj = new Date(dateStr);
            const dayName = i === 0 ? 'Today' : dateObj.toLocaleDateString('en-US', { weekday: 'short' });

            const item = document.createElement('div');
            item.className = 'forecast-item';
            item.innerHTML = `
                <div class="forecast-date">${dayName}</div>
                <div class="forecast-icon">${icon}</div>
                <div class="forecast-temp">${maxTemp}° <span style="color:var(--text-secondary);font-size:0.8em">${minTemp}°</span></div>
            `;
            forecastRow.appendChild(item);
        }
    }

    function renderChart(hourly, currentTimeStr) {
        if (!hourly) return;

        // Find index of current hour
        const currTimeMarker = currentTimeStr.substring(0, 13);
        const currentIndex = hourly.time.findIndex(t => t.startsWith(currTimeMarker));
        const startIndex = currentIndex >= 0 ? currentIndex : 0;

        // Take next 24 hours
        const endDataIndex = Math.min(startIndex + 24, hourly.time.length);
        const times = hourly.time.slice(startIndex, endDataIndex).map(t => {
            const date = new Date(t);
            return date.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });
        });
        const temps = hourly.temperature_2m.slice(startIndex, endDataIndex);

        if (weatherChart) {
            weatherChart.destroy();
        }

        weatherChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: times,
                datasets: [
                    {
                        label: 'Temperature (°C)',
                        data: temps,
                        borderColor: '#ff7b00',
                        backgroundColor: 'rgba(255, 123, 0, 0.2)',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    x: {
                        ticks: { color: 'rgba(0,0,0,0.6)', maxTicksLimit: 8 },
                        grid: { display: false }
                    },
                    y: {
                        ticks: { color: 'rgba(0,0,0,0.6)' },
                        grid: { color: 'rgba(0,0,0,0.05)' }
                    }
                }
            }
        });
    }

    function renderMap(lat, lon) {
        if (!map) {
            // Initialize map
            map = L.map('weather-map').setView([lat, lon], 10);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(map);
            mapMarker = L.marker([lat, lon]).addTo(map);
        } else {
            // Update map view and marker
            map.setView([lat, lon], 10);
            mapMarker.setLatLng([lat, lon]);
        }

        // Fix Leaflet sizing issue when container is initially hidden
        setTimeout(() => {
            map.invalidateSize();
        }, 300);
    }

    function showLoading() {
        weatherCard.style.display = 'none';
        forecastContainer.style.display = 'none';
        chartContainer.style.display = 'none';
        mapWrapper.style.display = 'none';
        errorMessage.style.display = 'none';
        loading.style.display = 'block';
    }

    function hideLoading() {
        loading.style.display = 'none';
    }

    function showError(msg) {
        hideLoading();
        weatherCard.style.display = 'none';
        forecastContainer.style.display = 'none';
        chartContainer.style.display = 'none';
        mapWrapper.style.display = 'none';
        errorMessage.textContent = msg;
        errorMessage.style.display = 'block';
    }

    function getWeatherCodeDetails(code) {
        // WMO Weather interpretation codes
        if ([0].includes(code)) return { icon: '☀️', text: 'Clear Sky' };
        if ([1, 2, 3].includes(code)) return { icon: '⛅', text: 'Partly Cloudy' };
        if ([45, 48].includes(code)) return { icon: '🌫️', text: 'Fog' };
        if ([51, 53, 55, 56, 57].includes(code)) return { icon: '🌧️', text: 'Drizzle' };
        if ([61, 63, 65, 66, 67].includes(code)) return { icon: '🌧️', text: 'Rain' };
        if ([71, 73, 75, 77].includes(code)) return { icon: '❄️', text: 'Snow' };
        if ([80, 81, 82].includes(code)) return { icon: '🌦️', text: 'Rain Showers' };
        if ([85, 86].includes(code)) return { icon: '🌨️', text: 'Snow Showers' };
        if ([95, 96, 99].includes(code)) return { icon: '⛈️', text: 'Thunderstorm' };
        return { icon: '🌍', text: 'Unknown' };
    }
});
