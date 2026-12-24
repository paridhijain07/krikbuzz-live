export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

const BUCKET_INDEX = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function isValidBucket(bucket) {
  return typeof bucket === 'string' && Object.prototype.hasOwnProperty.call(BUCKET_INDEX, bucket);
}

export function getBucket(runs) {
  const n = Number(runs);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Invalid runs value: ${runs}`);
  }
  if (n <= 5) return '0-5';
  if (n <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(predictedBucket, actualRuns) {
  if (!isValidBucket(predictedBucket)) {
    throw new Error(`Invalid prediction bucket: ${predictedBucket}`);
  }
  const actualBucket = getBucket(actualRuns);
  const diff = Math.abs(BUCKET_INDEX[predictedBucket] - BUCKET_INDEX[actualBucket]);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}
