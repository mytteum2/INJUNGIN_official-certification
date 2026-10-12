CREATE TYPE "ShipmentTrackingStatus" AS ENUM (
    'PREPARING',
    'PICKED_UP',
    'LEFT_JEJU',
    'IN_TRANSIT_SEA',
    'ARRIVED_MAINLAND',
    'HUB_PROCESSING',
    'OUT_FOR_DELIVERY',
    'DELIVERED'
);

CREATE TYPE "ShipmentTrackingSource" AS ENUM ('CARRIER_API', 'ADMIN');

ALTER TABLE "Shipment"
ADD COLUMN "trackingStatus" "ShipmentTrackingStatus" NOT NULL DEFAULT 'PREPARING',
ADD COLUMN "lastTrackedAt" TIMESTAMP(3),
ADD COLUMN "trackingErrorAt" TIMESTAMP(3);

UPDATE "Shipment" s
SET "trackingStatus" = CASE
    WHEN o."status" = 'DELIVERED' THEN 'DELIVERED'::"ShipmentTrackingStatus"
    WHEN o."status" = 'SHIPPING' THEN 'PICKED_UP'::"ShipmentTrackingStatus"
    ELSE 'PREPARING'::"ShipmentTrackingStatus"
END
FROM "Order" o
WHERE s."orderId" = o."id";

CREATE TABLE "ShipmentTrackingEvent" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "status" "ShipmentTrackingStatus" NOT NULL,
    "location" TEXT,
    "description" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "source" "ShipmentTrackingSource" NOT NULL DEFAULT 'CARRIER_API',
    CONSTRAINT "ShipmentTrackingEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShipmentTrackingEvent_eventKey_key" ON "ShipmentTrackingEvent"("eventKey");
CREATE INDEX "ShipmentTrackingEvent_shipmentId_occurredAt_idx" ON "ShipmentTrackingEvent"("shipmentId", "occurredAt");
ALTER TABLE "ShipmentTrackingEvent"
ADD CONSTRAINT "ShipmentTrackingEvent_shipmentId_fkey"
FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
