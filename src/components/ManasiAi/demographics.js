import { Country, State } from "country-state-city";

// Shared by the roadmap details form and the profile edit pop-up

// Order of the demographic screens. "location" asks age, country, state and city;
// "contact" asks phone and email.
export const DEMOGRAPHIC_STEPS = ["name", "gender", "location", "contact"];

export const GENDER_OPTIONS = ["Male", "Female" , "Prefer not to say"];

// Countries come from country-state-city; names are what we store
const ALL_COUNTRIES = Country.getAllCountries();
export const COUNTRY_NAMES = ALL_COUNTRIES.map((c) => c.name);

// State names for a country name; empty when the package has none
export const getStateNames = (countryName) => {
  const country = ALL_COUNTRIES.find((c) => c.name === countryName);
  return country
    ? State.getStatesOfCountry(country.isoCode).map((s) => s.name)
    : [];
};

// The package's city list is ~7.7 MB, too big to bundle, so it is fetched
// from a CDN the first time it is needed. Same version as package.json so it
// matches the bundled countries and states. Rows are
// [name, countryCode, stateCode, latitude, longitude]
const CITY_DATA_URL =
  "https://cdn.jsdelivr.net/npm/country-state-city@3.2.1/lib/assets/city.json";

// One download per page load: city names keyed by "countryCode|stateCode"
let cityIndexPromise = null;
const loadCityIndex = () => {
  if (!cityIndexPromise) {
    cityIndexPromise = fetch(CITY_DATA_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`City list request failed: ${res.status}`);
        return res.json();
      })
      .then((rows) => {
        const index = new Map();
        for (const [name, countryCode, stateCode] of rows) {
          const key = `${countryCode}|${stateCode}`;
          if (!index.has(key)) index.set(key, new Set());
          index.get(key).add(name);
        }
        return index;
      })
      .catch((err) => {
        // Let the next lookup try again
        cityIndexPromise = null;
        throw err;
      });
  }
  return cityIndexPromise;
};

// Starts the city download early (e.g. when the location screen opens)
export const preloadCities = () => {
  loadCityIndex().catch(() => {});
};

// City names for a country and state name, sorted; empty when there are
// none. Rejects when the list can't be downloaded
export const getCityNames = async (countryName, stateName) => {
  const country = ALL_COUNTRIES.find((c) => c.name === countryName);
  if (!country || !stateName) return [];
  const state = State.getStatesOfCountry(country.isoCode).find(
    (s) => s.name === stateName,
  );
  if (!state) return [];
  const index = await loadCityIndex();
  return [...(index.get(`${country.isoCode}|${state.isoCode}`) ?? [])].sort();
};

// Basic shape check (name@domain.tld); the one-time code proves the rest
export const isValidEmail = (email) => {
  const value = email.trim();
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
};

// 7–15 digits; allows +, spaces, dashes and brackets
export const isValidPhone = (phone) => {
  const digits = phone.replace(/\D/g, "");
  return (
    /^[+\d\s()-]+$/.test(phone) && digits.length >= 7 && digits.length <= 15
  );
};
