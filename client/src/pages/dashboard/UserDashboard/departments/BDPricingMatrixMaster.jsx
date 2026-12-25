import React from 'react';
import PricingMatrix from '../users/PricingMatrix/PricingMatrix';

/**
 * Enterprise BDPricingMatrixMaster
 * Powered by full Pricing Matrix & Pricing Management Engine
 */
export default function BDPricingMatrixMaster(props) {
  return <PricingMatrix isEmbedded={true} {...props} />;
}
