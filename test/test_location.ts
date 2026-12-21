import {expect} from 'chai';
import sinon from 'sinon';

import getRollbar from '../codemancer/js/rollbar.js';
import Storage from '../codemancer/js/storage.js';
import {
  Location, roundCoordinate, targetLocation,
} from '../codemancer/js/location.js';

const cachedLocation = {
  lat: 40.71, lng: -74.01,
  timezone: 'America/New_York',
  displayName: 'New York, NY',
};

describe('targetLocation', function() {
  it('returns data', function() {
    expect(targetLocation.lat).to.be.a('number');
    expect(targetLocation.lng).to.be.a('number');
  });
});

describe('Location.getLocation', function() {
  it('returns targetLocation by default', async function() {
    const loc = new Location();
    const data = await loc.getLocation();
    expect(data).to.equal(targetLocation);
  });
});

describe('Location.getLocation', function() {
  it('returns the cached location when one is stored', async function() {
    const getData = sinon.stub(Storage, 'getExpirableData').returns(JSON.stringify(cachedLocation));
    try {
      const loc = new Location();
      const data = await loc.getLocation();
      expect(data).to.deep.equal(cachedLocation);
    } finally {
      getData.restore();
    }
  });
});

describe('roundCoordinate', function() {
  it('rounds to 1 decimal place', function() {
    expect(roundCoordinate(37.774929)).to.equal(37.8);
    expect(roundCoordinate(-122.419416)).to.equal(-122.4);
  });
});

describe('Location.loadLocation', function() {
  it('requests the location with rounded coordinates', async function() {
    const requestedKeys: string[] = [];
    const getData = sinon.stub(Storage, 'getExpirableData').callsFake((key: string) => {
      requestedKeys.push(key);
      return key.includes('/location/') ? JSON.stringify(cachedLocation) : null;
    });
    const setData = sinon.stub(Storage, 'setExpirableData');
    const getCurrentPosition = sinon.stub(navigator.geolocation, 'getCurrentPosition')
      .callsFake((success) => success({
        coords: {latitude: 37.774929, longitude: -122.419416},
      } as unknown as GeolocationPosition));
    try {
      const loc = new Location();
      const data = await loc.loadLocation();
      expect(data).to.deep.equal(cachedLocation);
      const url = new URL(requestedKeys.find((key) => key.includes('/location/')) as string);
      expect(url.searchParams.get('latitude')).to.equal('37.8');
      expect(url.searchParams.get('longitude')).to.equal('-122.4');
    } finally {
      getData.restore();
      setData.restore();
      getCurrentPosition.restore();
    }
  });

  it('returns a Promise', async function() {
    const getCurrentPosition = sinon.stub(navigator.geolocation, 'getCurrentPosition')
      .callsFake((_success, error) => error?.(new Error('denied') as unknown as GeolocationPositionError));
    const rollbarError = sinon.stub(getRollbar(), 'error');
    try {
      const loc = new Location();
      const result = loc.loadLocation();
      expect(result).to.be.instanceOf(Promise);
      await result;
    } finally {
      getCurrentPosition.restore();
      rollbarError.restore();
    }
  });

  it('falls back to the cached location when geolocation is denied', async function() {
    const getData = sinon.stub(Storage, 'getExpirableData').returns(JSON.stringify(cachedLocation));
    const getCurrentPosition = sinon.stub(navigator.geolocation, 'getCurrentPosition')
      .callsFake((_success, error) => error?.(new Error('denied') as unknown as GeolocationPositionError));
    const rollbarError = sinon.stub(getRollbar(), 'error');
    try {
      const loc = new Location();
      const data = await loc.loadLocation();
      expect(data).to.deep.equal(cachedLocation);
    } finally {
      getData.restore();
      getCurrentPosition.restore();
      rollbarError.restore();
    }
  });

  it('falls back to targetLocation when there is no cached location', async function() {
    const getData = sinon.stub(Storage, 'getExpirableData').returns(null);
    const getCurrentPosition = sinon.stub(navigator.geolocation, 'getCurrentPosition')
      .callsFake((_success, error) => error?.(new Error('denied') as unknown as GeolocationPositionError));
    const rollbarError = sinon.stub(getRollbar(), 'error');
    try {
      const loc = new Location();
      const data = await loc.loadLocation();
      expect(data).to.equal(targetLocation);
    } finally {
      getData.restore();
      getCurrentPosition.restore();
      rollbarError.restore();
    }
  });
});
