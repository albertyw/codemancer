import $ from 'jquery';

import getRollbar from './rollbar.js';
import { requestPromise } from './util.js';
import Storage from './storage.js';
import { LocationData } from '../../server/location.js';

const baseURL = '/location/';
const cacheDuration = 24 * 60 * 60 * 1000;
const backupDuration = 7 * 24 * 60 * 60 * 1000;
const locationStorageKey = 'userLocation';
const locationStorageVersion = '1';
const locationStorageDuration = 365 * 24 * 60 * 60 * 1000;

const sanFranciscoLocation: LocationData = {
  lat: 37.78, lng: -122.41,
  timezone: 'America/Los_Angeles',
  displayName: 'San Francisco, CA',
};
export const targetLocation = sanFranciscoLocation;
/*
const losAltosLocation: LocationData = {
  lat: 37.39, lng: -122.11,
  timezone: 'America/Los_Angeles',
  displayName: '',
};
export const targetLocation = losAltosLocation;
*/


// ~11 km precision, so precise location never reaches request logs
export function roundCoordinate(value: number): number {
  return Math.round(value * 10) / 10;
}

function loadCachedLocation(): LocationData {
  const cached = Storage.getExpirableData(locationStorageKey, locationStorageDuration, false, locationStorageVersion);
  if (cached) {
    try {
      const data = JSON.parse(cached) as LocationData;
      if (typeof data.lat === 'number' && typeof data.lng === 'number') {
        return data;
      }
    } catch {
      // ignore malformed cache
    }
  }
  return targetLocation;
}

export class Location {
  #locationData: Promise<LocationData> = Promise.resolve(loadCachedLocation());

  getLocation(): Promise<LocationData> {
    return this.#locationData;
  }

  loadLocation(): Promise<LocationData> {
    this.#locationData = new Promise<GeolocationCoordinates>((resolve, reject) => {
      return navigator.geolocation.getCurrentPosition((position) => {
        return resolve(position.coords);
      }, (error) => {
        getRollbar().error('Failed to get geolocation', error);
        reject(error);
      });
    }).then((coordinates: GeolocationCoordinates) => {
      const url = new URL(baseURL, window.location.href);
      url.searchParams.set('latitude', roundCoordinate(coordinates.latitude).toString());
      url.searchParams.set('longitude', roundCoordinate(coordinates.longitude).toString());
      return requestPromise(url.href, cacheDuration, backupDuration);
    }).then((data) => {
      Storage.setExpirableData(locationStorageKey, JSON.stringify(data), locationStorageVersion);
      return data;
    }).catch((error) => {
      getRollbar().error('Failed to geocode', error);
      const fallback = loadCachedLocation();
      this.#locationData = Promise.resolve(fallback);
      return fallback;
    }) as Promise<LocationData>;
    this.showLocation(this.#locationData);
    return this.#locationData;
  }

  #renderLocation(location: LocationData): void {
    const cityElement = $('#city');
    cityElement.html(location.displayName);
  }

  showLocation(locationData: Promise<LocationData>): void {
    locationData.then(this.#renderLocation);
  }
}

export const location = new Location();

export function load(): void {
  location.showLocation(location.getLocation());
}
