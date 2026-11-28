-- TORQ AI · 0010 · Tipo de veículo: carro, caminhonete/SUV, caminhão, ônibus, moto e máquina agrícola.
-- Os veículos já cadastrados ficam como "carro" (podem ser editados depois).
alter table public.vehicles add column if not exists category text not null default 'car';
alter table public.vehicles drop constraint if exists vehicles_category_valid;
alter table public.vehicles add constraint vehicles_category_valid
  check (category in ('car', 'pickup', 'truck', 'bus', 'motorcycle', 'agricultural'));

alter table public.shop_vehicles add column if not exists category text not null default 'car';
alter table public.shop_vehicles drop constraint if exists shop_vehicles_category_valid;
alter table public.shop_vehicles add constraint shop_vehicles_category_valid
  check (category in ('car', 'pickup', 'truck', 'bus', 'motorcycle', 'agricultural'));
