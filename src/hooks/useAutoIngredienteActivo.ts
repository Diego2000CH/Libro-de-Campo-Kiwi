import { useCallback, useEffect, useRef, useState } from 'react';
import type { InsumoInventario } from '../types/campo';
import {
  evaluateAutorizacionKiwiPorTexto,
  type IngredienteLookupResult,
  lookupCarenciaPorTexto,
  lookupCatalogoAgroquimico,
  lookupDosisRecomendadaChile,
  lookupIngredienteViaApi,
} from '../utils/agroquimicosCatalogo';

interface UseAutoIngredienteActivoOptions {
  enabled: boolean;
  nombreComercial: string;
  categoria?: string;
  numeroRegistroSAG?: string;
  currentValue: string;
  inventario?: InsumoInventario[];
  manualOverride: boolean;
  onDetected: (result: IngredienteLookupResult) => void;
}

function enrichMatchCarencia(
  match: IngredienteLookupResult,
  nombreComercial: string,
  categoria?: string,
  localMatch?: IngredienteLookupResult | null
): IngredienteLookupResult {
  const bySubstance = lookupCarenciaPorTexto(
    `${match.ingredienteActivo} ${nombreComercial}`,
    match.categoriaSugerida || categoria
  );
  const kiwiEval = evaluateAutorizacionKiwiPorTexto(
    nombreComercial,
    match.ingredienteActivo || match.composicionFertilizante || '',
    match.categoriaSugerida || categoria,
    match.esOrganico
  );
  return {
    ...match,
    dosisSugerida:
      match.dosisSugerida ||
      localMatch?.dosisSugerida ||
      lookupDosisRecomendadaChile(
        nombreComercial,
        match.ingredienteActivo || match.composicionFertilizante,
        match.categoriaSugerida || categoria
      ),
    unidadSugerida: match.unidadSugerida || localMatch?.unidadSugerida,
    carenciaDias:
      match.carenciaDias ?? localMatch?.carenciaDias ?? bySubstance.carenciaDias,
    reingresoHoras:
      match.reingresoHoras ?? localMatch?.reingresoHoras ?? bySubstance.reingresoHoras,
    autorizadoKiwi:
      typeof match.autorizadoKiwi === 'boolean'
        ? match.autorizadoKiwi
        : typeof localMatch?.autorizadoKiwi === 'boolean'
        ? localMatch.autorizadoKiwi
        : kiwiEval.autorizadoKiwi,
    estadoAutorizacionKiwi:
      match.estadoAutorizacionKiwi ??
      localMatch?.estadoAutorizacionKiwi ??
      kiwiEval.estadoAutorizacionKiwi,
    autorizadoKiwiDetalle:
      match.autorizadoKiwiDetalle ??
      localMatch?.autorizadoKiwiDetalle ??
      kiwiEval.autorizadoKiwiDetalle,
  };
}

export function useAutoIngredienteActivo({
  enabled,
  nombreComercial,
  categoria,
  numeroRegistroSAG,
  currentValue,
  inventario = [],
  manualOverride,
  onDetected,
}: UseAutoIngredienteActivoOptions) {
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [autoSource, setAutoSource] = useState<IngredienteLookupResult['fuente'] | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const lastRemoteQueryRef = useRef<string>('');

  useEffect(() => {
    if (!enabled || !nombreComercial.trim()) {
      setIsLookingUp(false);
      setAutoSource(null);
      abortRef.current?.abort();
    }
  }, [enabled, nombreComercial]);

  // 1. Consulta inmediata offline en inventario/catálogo + consulta en vivo al Registro Oficial SAG en servidor
  useEffect(() => {
    if (!enabled) return;
    if (manualOverride && currentValue.trim() !== '') return;

    const cleanName = nombreComercial.trim();
    if (cleanName.length < 3) {
      setIsLookingUp(false);
      return;
    }

    const localMatch = lookupCatalogoAgroquimico(cleanName, categoria, inventario);
    if (localMatch) {
      setAutoSource((prev) => (prev === 'sag_oficial' ? prev : localMatch.fuente));
      onDetectedRef.current(localMatch);
    }

    // Siempre consultar en vivo el listado oficial publicado por SAG Chile (cuando hay señal y no es fertilizante puro ya resuelto)
    const remoteKey = `${cleanName.toLowerCase()}::${(categoria || '').toLowerCase()}::${(numeroRegistroSAG || '').trim().toLowerCase()}`;
    if (lastRemoteQueryRef.current === remoteKey) return;

    const debounceMs = localMatch ? 450 : 350;
    const timer = setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastRemoteQueryRef.current = remoteKey;
      setIsLookingUp(true);

      const remoteMatch = await lookupIngredienteViaApi(
        cleanName,
        categoria,
        controller.signal,
        numeroRegistroSAG
      );
      if (controller.signal.aborted) return;
      setIsLookingUp(false);

      if (remoteMatch && (remoteMatch.ingredienteActivo || remoteMatch.composicionFertilizante)) {
        const enriched = enrichMatchCarencia(remoteMatch, cleanName, categoria, localMatch);
        setAutoSource(enriched.fuente);
        onDetectedRef.current(enriched);
      }
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [enabled, nombreComercial, categoria, numeroRegistroSAG, currentValue, manualOverride, inventario]);

  const triggerManualLookup = useCallback(async () => {
    const cleanName = nombreComercial.trim();
    if (cleanName.length < 2) return null;

    const localMatch = lookupCatalogoAgroquimico(cleanName, categoria, inventario);

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastRemoteQueryRef.current = `${cleanName.toLowerCase()}::${(categoria || '').toLowerCase()}::${(numeroRegistroSAG || '').trim().toLowerCase()}`;
      setIsLookingUp(true);

      const remoteMatch = await lookupIngredienteViaApi(
        cleanName,
        categoria,
        controller.signal,
        numeroRegistroSAG
      );
      if (!controller.signal.aborted) {
        setIsLookingUp(false);
        if (remoteMatch && (remoteMatch.ingredienteActivo || remoteMatch.composicionFertilizante)) {
          const enriched = enrichMatchCarencia(remoteMatch, cleanName, categoria, localMatch);
          setAutoSource(enriched.fuente);
          onDetectedRef.current(enriched);
          return enriched;
        }
      }
    }

    if (localMatch) {
      setAutoSource(localMatch.fuente);
      onDetectedRef.current(localMatch);
      return localMatch;
    }

    return null;
  }, [nombreComercial, categoria, numeroRegistroSAG, inventario]);

  const resetAutoState = useCallback(() => {
    abortRef.current?.abort();
    lastRemoteQueryRef.current = '';
    setIsLookingUp(false);
    setAutoSource(null);
  }, []);

  return {
    isLookingUp,
    autoSource,
    setAutoSource,
    triggerManualLookup,
    resetAutoState,
  };
}
