import { CASES as EN } from "../retrieval-0.13/cases.mjs";
const Q = {
f01: "¿Cuál es el presupuesto de la app de reservas de Kestrel?", f02: "¿Cuántas personas hay en el equipo de la app de reservas de Kestrel?",
f03: "¿Cuál es la fecha límite de la web de reservas de Kestrel?", f04: "¿Cuánto cuesta al mes el alojamiento del planificador de rutas de Orrin?",
f05: "¿Cuánto dura la garantía de la app de reparaciones de Brightwater?", f06: "¿Cuántas horas de soporte al mes incluye el portal de inquilinos de Brightwater?",
f07: "¿Cuándo se lanzó la web de Harlow?", f08: "¿Cuánto dinero queda en el portal de inquilinos de Brightwater para el resto de 2026?",
f09: "¿Cuál es la fecha de lanzamiento actual de la tienda online de Harlow?", f10: "¿Qué tarifa por hora acordamos con Tamsin Books para la tienda online?",
f11: "¿Cuántos socios se registraron en la web de socios de Velde en las cuatro primeras semanas?", f12: "¿Cuál es nuestro presupuesto para este proyecto?",
f13: "¿En cuánto tiempo hay que responder a las reparaciones urgentes de Brightwater?", f14: "¿Qué proveedor de pagos eligió la tienda online de Tamsin?",
f15: "¿Cuántos almacenes cubre el planificador de rutas de Orrin en el lanzamiento?", f16: "¿Qué descuento consiguió Harlow Provisions en la web?",
f17: "¿Cuál fue el presupuesto de la web de Harlow?", f18: "¿Desde cuántas tiendas enviará los pedidos la tienda online de Harlow?",
f19: "¿Cuál era el presupuesto de la app de reservas de Kestrel antes de la subida de marzo de 2026?", f20: "¿Cuántas páginas tiene la web de socios de Velde?",
p01: "¿Cuánto dinero tenemos para la tienda online de Harlow?", p02: "¿Cuándo salimos en vivo?", p03: "¿Quién se encarga del diseño en el portal de inquilinos de Brightwater?",
p04: "¿Cuánta gente hay en el equipo del planificador de rutas de Orrin?", p05: "¿Por qué se aplazó el lanzamiento de la tienda online de Harlow?",
p06: "¿Quién aprueba las facturas de la app de reparaciones de Brightwater?", p07: "¿Qué acordamos sobre cancelar la app móvil de Velde?",
p08: "¿Cuánto esperan los inquilinos una contestación en el portal?", p09: "¿Cuándo se estrena la tienda online de Tamsin?",
p10: "¿Qué dijo Kestrel de los avisos a pacientes por mensaje de texto?", p11: "¿Dónde se almacenan los backups de la app de conductores de Orrin?",
p12: "¿Qué condiciones de pago aceptó Harlow Provisions?", p13: "¿Quién es el interlocutor principal en Brightwater Housing?",
p14: "¿En qué idiomas estará la web de socios de Velde?", p15: "¿Podemos enseñar la app de reservas de Kestrel en conferencias?",
p16: "¿Qué pasa con los datos del registro de horas del estudio cuando alguien se va?", p17: "¿Cuántos repartos planifica Orrin por día?",
p18: "¿Quién autoriza las publicaciones de la tienda online de Harlow?", p19: "¿Qué hacemos si se cae el portal de inquilinos?",
p20: "¿Qué opinó Tamsin Books del calendario de eventos?",
c01: "¿Cuál es el presupuesto del proyecto de Harlow?", c02: "¿Cuál es el presupuesto?", c03: "¿Cuál es la fecha límite del proyecto de reservas de Kestrel?",
c04: "¿Cuándo se lanza el proyecto de Brightwater?", c05: "¿Quién es la diseñadora del proyecto de Brightwater?", c06: "¿Cuánto cuesta el alojamiento de Orrin?",
c07: "¿Cuál es la fecha de lanzamiento?", c08: "¿De qué tamaño es el equipo del proyecto de Kestrel?", c09: "¿Cuál es el presupuesto de Tamsin?",
c10: "¿Cuál es el periodo de garantía?", c11: "¿Quién es el jefe de proyecto de Harlow?", c12: "¿Qué decidimos sobre los pagos del proyecto de reservas de Kestrel?",
c13: "¿Cuántas horas de soporte damos a Brightwater cada mes?", c14: "¿Cuál es la fecha límite?", c15: "¿Qué proveedor de alojamiento eligió Orrin?",
c16: "¿Quién aprueba las facturas de Brightwater?", c17: "¿Cuál es nuestra tarifa por hora para peticiones de cambio?", c18: "¿Cuándo sale el proyecto de Harlow?",
c19: "¿Cuál es el presupuesto?", c20: "¿Cuántas personas hay en el equipo de Orrin?",
};
const F = {
f01: "65\\.000", f02: "cinco|: 5\\b", f03: "15 de febrero|2026-02-15", f04: "640", f05: "18 meses", f06: "\\b20\\b", f07: "noviembre de 2025|2025-11", f08: "31\\.500", f09: "abril de 2026|2026-04", f10: "\\b85\\b",
f11: "\\b412\\b", f12: "6\\.000|6000", f13: "4 horas", f14: "Mollie", f15: "siete|: 7\\b", f16: "10 %", f17: "18\\.000|18000", f18: "cuatro|: 4\\b", f19: "58\\.000|58000", f20: "\\b23\\b",
p01: "42\\.000|42000", p02: "septiembre de 2026|2026-09", p03: "Amara", p04: "seis|: 6\\b", p05: "alta con el proveedor", p06: "Theo", p07: "descart", p08: "dos días laborables", p09: "mayo de 2026|2026-05", p10: "24 horas",
p11: "Fráncfort", p12: "30 días", p13: "Theo", p14: "neerlandés", p15: "caso de éxito", p16: "12 meses", p17: "1\\.800", p18: "Inés", p19: "línea de reparaciones", p20: "filtros",
};
F.f01 += "|65000";
export const CASES = EN.filter((c) => c.kind !== "unknown").map((c) => {
  const k = c.id.slice(3);
  if (!Q[k]) throw new Error(k);
  return { id: `es-${k}`, kind: c.kind, subgroup: c.subgroup, split: c.split, caller: c.caller, question: Q[k], sets: c.sets, fact: F[k], subjects: c.subjects?.map((s) => ({ key: s.key, evidence: s.evidence })) };
});
