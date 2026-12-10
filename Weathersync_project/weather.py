import urllib.request
import urllib.parse
import json
import sys
import os

# ANSI escape codes for colors
class Colors:
    HEADER = '\033[95m'
    OKBLUE = '\033[94m'
    OKCYAN = '\033[96m'
    OKGREEN = '\033[92m'
    WARNING = '\033[93m'
    FAIL = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'
    UNDERLINE = '\033[4m'

def get_coordinates(city_name):
    # Geocoding API by OpenStreetMap Nominatim (Supports Villages and Cities better than Open-Meteo)
    url = f"https://nominatim.openstreetmap.org/search?q={urllib.parse.quote(city_name)}&format=json&limit=1"
    try:
        # Nominatim requires a custom User-Agent
        req = urllib.request.Request(url, headers={'User-Agent': 'WeatherAppTest/1.0', 'Accept-Language': 'en'})
        with urllib.request.urlopen(req) as response:
            data = json.loads(response.read().decode())
            if len(data) > 0:
                result = data[0]
                
                # Try to extract a clean name
                display_name = result.get("display_name", "")
                parts = display_name.split(',')
                name = parts[0].strip()
                country = parts[-1].strip() if len(parts) > 1 else ""
                
                return float(result["lat"]), float(result["lon"]), name, country
            else:
                return None
    except Exception as e:
        print(f"{Colors.FAIL}Error fetching location data: {e}{Colors.ENDC}")
        return None

def get_weather(lat, lon):
    # Weather Forecast API by Open-Meteo (Free, no API key required)
    url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current_weather=true"
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req) as response:
            data = json.loads(response.read().decode())
            if "current_weather" in data:
                return data["current_weather"]
            else:
                return None
    except Exception as e:
        print(f"{Colors.FAIL}Error fetching weather data: {e}{Colors.ENDC}")
        return None

def weather_icon(weathercode):
    # WMO Weather interpretation codes
    if weathercode in [0]:
        return f"{Colors.WARNING}☀️  Clear sky{Colors.ENDC}"
    elif weathercode in [1, 2, 3]:
        return f"{Colors.OKCYAN}⛅ Partly cloudy{Colors.ENDC}"
    elif weathercode in [45, 48]:
        return "🌫️  Fog"
    elif weathercode in [51, 53, 55, 56, 57]:
        return f"{Colors.OKBLUE}🌧️  Drizzle{Colors.ENDC}"
    elif weathercode in [61, 63, 65, 66, 67]:
        return f"{Colors.OKBLUE}🌧️  Rain{Colors.ENDC}"
    elif weathercode in [71, 73, 75, 77]:
        return "❄️  Snow"
    elif weathercode in [80, 81, 82]:
        return f"{Colors.OKBLUE}🌦️  Rain showers{Colors.ENDC}"
    elif weathercode in [85, 86]:
        return "🌨️  Snow showers"
    elif weathercode in [95, 96, 99]:
        return f"{Colors.FAIL}⛈️  Thunderstorm{Colors.ENDC}"
    else:
        return "🌍 Unknown"

def main():
    # Enable ANSI escape codes on Windows cmd/powershell
    if os.name == 'nt':
        os.system('color')
        
    print(f"\n{Colors.OKCYAN}{Colors.BOLD}☁️ === Terminal Weather App === ☀️{Colors.ENDC}\n")
    
    if len(sys.argv) > 1:
        city = " ".join(sys.argv[1:])
    else:
        try:
            city = input(f"{Colors.OKBLUE}Enter city name: {Colors.ENDC}")
        except KeyboardInterrupt:
            print(f"\n{Colors.WARNING}Exiting...{Colors.ENDC}")
            return
    
    if not city.strip():
        print(f"{Colors.FAIL}City name cannot be empty.{Colors.ENDC}")
        return

    print(f"\n{Colors.WARNING}Searching for '{city}'...{Colors.ENDC}")
    location = get_coordinates(city)
    
    if location:
        lat, lon, name, country = location
        print(f"{Colors.OKGREEN}Found: {name}, {country}{Colors.ENDC}")
        
        weather = get_weather(lat, lon)
        if weather:
            temp = weather.get("temperature", 0)
            wind = weather.get("windspeed", 0)
            wind_dir = weather.get("winddirection", 0)
            code = weather.get("weathercode", 0)
            time_str = weather.get("time", "")
            
            icon = weather_icon(code)
            
            print(f"\n{Colors.BOLD}{Colors.HEADER}┌────────────── Current Weather ──────────────┐{Colors.ENDC}")
            print(f"{Colors.BOLD}{Colors.HEADER}│{Colors.ENDC}")
            print(f"{Colors.BOLD}{Colors.HEADER}│{Colors.ENDC}  {Colors.BOLD}Condition:{Colors.ENDC}   {icon}")
            print(f"{Colors.BOLD}{Colors.HEADER}│{Colors.ENDC}  {Colors.BOLD}Temperature:{Colors.ENDC} {Colors.WARNING}{temp}°C{Colors.ENDC}")
            print(f"{Colors.BOLD}{Colors.HEADER}│{Colors.ENDC}  {Colors.BOLD}Wind:{Colors.ENDC}        {Colors.OKCYAN}{wind} km/h{Colors.ENDC} (Direction: {wind_dir}°)")
            print(f"{Colors.BOLD}{Colors.HEADER}│{Colors.ENDC}  {Colors.BOLD}Local Time:{Colors.ENDC}  {time_str.replace('T', ' ')}")
            print(f"{Colors.BOLD}{Colors.HEADER}│{Colors.ENDC}")
            print(f"{Colors.BOLD}{Colors.HEADER}└─────────────────────────────────────────────┘{Colors.ENDC}\n")
        else:
            print(f"{Colors.FAIL}Could not get weather data.{Colors.ENDC}")
    else:
        print(f"{Colors.FAIL}City not found. Please try another name.{Colors.ENDC}")

if __name__ == "__main__":
    main()
