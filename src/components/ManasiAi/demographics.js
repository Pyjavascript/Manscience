import { City, Country, State } from "country-state-city";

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

// City names for a country and state name; empty when the package has none
export const getCityNames = (countryName, stateName) => {
  const country = ALL_COUNTRIES.find((c) => c.name === countryName);
  if (!country || !stateName) return [];
  const state = State.getStatesOfCountry(country.isoCode).find(
    (s) => s.name === stateName,
  );
  return state
    ? [
        ...new Set(
          City.getCitiesOfState(country.isoCode, state.isoCode).map(
            (c) => c.name,
          ),
        ),
      ]
    : [];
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
