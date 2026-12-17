/**
 * Cliente de los servicios web SOAP del SRI (recepción y autorización offline).
 *
 * Endpoints confirmados en el WSDL oficial:
 * - Pruebas:      https://celcer.sri.gob.ec/comprobantes-electronicos-ws/...
 * - Producción:   https://cel.sri.gob.ec/comprobantes-electronicos-ws/...
 */
import { Injectable } from '@nestjs/common';
import { DOMParser } from '@xmldom/xmldom';
import type { SriEnvironment } from './access-key';

export interface SriMessage {
  identifier?: string;
  message?: string;
  additionalInfo?: string;
  type?: string;
}

export interface ReceptionResult {
  status: 'RECEIVED' | 'RETURNED' | 'ERROR';
  messages: SriMessage[];
}

export interface AuthorizationResult {
  status: 'AUTHORIZED' | 'NOT_AUTHORIZED' | 'IN_PROCESS' | 'ERROR';
  authorizationNumber?: string;
  authorizedAt?: Date;
  authorizedXml?: string;
  messages: SriMessage[];
}

const HOSTS: Record<SriEnvironment, string> = {
  TEST: 'https://celcer.sri.gob.ec',
  PRODUCTION: 'https://cel.sri.gob.ec',
};

const RECEPTION_PATH =
  '/comprobantes-electronicos-ws/RecepcionComprobantesOffline';
const AUTHORIZATION_PATH =
  '/comprobantes-electronicos-ws/AutorizacionComprobantesOffline';

function elementsByLocalName(node: any, localName: string, out: any[] = []): any[] {
  if (!node) return out;
  if (node.localName === localName) out.push(node);
  for (let i = 0; i < (node.childNodes?.length ?? 0); i += 1) {
    elementsByLocalName(node.childNodes[i], localName, out);
  }
  return out;
}

function firstElement(node: any, localName: string): any {
  return elementsByLocalName(node, localName)[0];
}

function textOf(parent: any, localName: string): string | undefined {
  const element = firstElement(parent, localName);
  return element?.textContent?.trim() || undefined;
}

function readMessages(scope: any): SriMessage[] {
  return elementsByLocalName(scope, 'mensaje').map((node) => ({
    identifier: textOf(node, 'identificador'),
    message: textOf(node, 'mensaje'),
    additionalInfo: textOf(node, 'informacionAdicional'),
    type: textOf(node, 'tipo'),
  }));
}

@Injectable()
export class SriClient {
  private endpoint(environment: SriEnvironment, path: string): string {
    return `${HOSTS[environment]}${path}`;
  }

  private async post(url: string, body: string): Promise<string> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: '""',
      },
      body,
      signal: AbortSignal.timeout(60_000),
    });
    return response.text();
  }

  async send(xmlSigned: string, environment: SriEnvironment): Promise<ReceptionResult> {
    const base64 = Buffer.from(xmlSigned, 'utf8').toString('base64');
    const envelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.recepcion">
  <soapenv:Header/>
  <soapenv:Body>
    <ec:validarComprobante><xml>${base64}</xml></ec:validarComprobante>
  </soapenv:Body>
</soapenv:Envelope>`;

    let raw: string;
    try {
      raw = await this.post(this.endpoint(environment, RECEPTION_PATH), envelope);
    } catch (error) {
      return {
        status: 'ERROR',
        messages: [{ message: `No se pudo conectar con el SRI: ${(error as Error).message}` }],
      };
    }

    const document = new DOMParser().parseFromString(raw, 'text/xml');
    const estado = textOf(document, 'estado');
    if (estado === 'RECIBIDA') {
      return { status: 'RECEIVED', messages: readMessages(document) };
    }
    if (estado === 'DEVUELTA') {
      return { status: 'RETURNED', messages: readMessages(document) };
    }
    const fault = textOf(document, 'faultstring');
    return {
      status: 'ERROR',
      messages: [
        {
          message:
            fault ??
            'Respuesta inesperada del servicio de recepción del SRI',
        },
      ],
    };
  }

  async authorize(
    accessKey: string,
    environment: SriEnvironment,
  ): Promise<AuthorizationResult> {
    const envelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.autorizacion">
  <soapenv:Header/>
  <soapenv:Body>
    <ec:autorizacionComprobante><claveAccesoComprobante>${accessKey}</claveAccesoComprobante></ec:autorizacionComprobante>
  </soapenv:Body>
</soapenv:Envelope>`;

    let raw: string;
    try {
      raw = await this.post(this.endpoint(environment, AUTHORIZATION_PATH), envelope);
    } catch (error) {
      return {
        status: 'ERROR',
        messages: [{ message: `No se pudo conectar con el SRI: ${(error as Error).message}` }],
      };
    }

    const document = new DOMParser().parseFromString(raw, 'text/xml');
    const authorizations = elementsByLocalName(document, 'autorizacion');
    const fault = textOf(document, 'faultstring');

    if (authorizations.length === 0) {
      return {
        status: fault ? 'ERROR' : 'IN_PROCESS',
        messages: fault ? [{ message: fault }] : [],
      };
    }

    for (const authorization of authorizations) {
      const estado = textOf(authorization, 'estado');
      if (estado === 'AUTORIZADO') {
        const authorizedAt = textOf(authorization, 'fechaAutorizacion');
        return {
          status: 'AUTHORIZED',
          authorizationNumber: textOf(authorization, 'numeroAutorizacion'),
          authorizedAt: authorizedAt ? new Date(authorizedAt) : new Date(),
          authorizedXml: textOf(authorization, 'comprobante'),
          messages: [],
        };
      }
      if (estado === 'NO AUTORIZADO') {
        return {
          status: 'NOT_AUTHORIZED',
          messages: readMessages(authorization),
        };
      }
    }

    return { status: 'IN_PROCESS', messages: [] };
  }
}
