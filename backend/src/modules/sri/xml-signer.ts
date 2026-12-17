/**
 * Firma electrónica XAdES-BES (enveloped, RSA-SHA1) para comprobantes del SRI.
 *
 * Se construye la firma completa y se calcula el digest de cada referencia sobre
 * el árbol DOM final, de modo que la canonización (C14N) coincide exactamente
 * con la que valida el SRI.
 */
import { createHash } from 'node:crypto';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { C14nCanonicalization } from 'xml-crypto';
import forge from 'node-forge';

export interface SigningMaterial {
  /** Clave privada en PEM extraída del certificado. */
  privateKeyPem: string;
  /** Certificado X.509 DER codificado en base64 (contenido de X509Certificate). */
  certificateBase64: string;
  /** Digest SHA-1 del DER del certificado en base64. */
  certificateDigestBase64: string;
  /** Nombre del emisor en formato X500. */
  issuerName: string;
  /** Número de serie del certificado en decimal. */
  serialNumber: string;
}

const DS_NS = 'http://www.w3.org/2000/09/xmldsig#';
const XADES_NS = 'http://uri.etsi.org/01903/v1.3.2#';
const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
const SHA1 = 'http://www.w3.org/2000/09/xmldsig#sha1';
const RSA_SHA1 = 'http://www.w3.org/2000/09/xmldsig#rsa-sha1';
const ENVELOPED = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature';

function sha1Base64(value: string): string {
  return createHash('sha1').update(value, 'utf8').digest('base64');
}

function allElements(node: any, localName: string, out: any[] = []): any[] {
  if (!node) return out;
  if (node.localName === localName || node.nodeName === localName) out.push(node);
  for (let i = 0; i < (node.childNodes?.length ?? 0); i += 1) {
    allElements(node.childNodes[i], localName, out);
  }
  return out;
}

function findFirst(node: any, localName: string): any {
  return allElements(node, localName)[0] ?? null;
}

function signSha1Rsa(content: string, privateKeyPem: string): string {
  const privateKey = forge.pki.privateKeyFromPem(privateKeyPem);
  const md = forge.md.sha1.create();
  md.update(content, 'utf8');
  return forge.util.encode64(privateKey.sign(md));
}

export function signInvoiceXml(xml: string, material: SigningMaterial): string {
  const parser = new DOMParser();
  const document = parser.parseFromString(xml, 'text/xml');
  const root = document.documentElement as any;
  const canonicalizer = new C14nCanonicalization();

  // 1. Digest del comprobante (sin la firma todavía presente).
  const documentDigest = sha1Base64(canonicalizer.process(root, {}));

  // 2. Esqueleto de firma con placeholders.
  const signingTime = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const signatureXml = [
    `<ds:Signature xmlns:ds="${DS_NS}" Id="Signature-veltro">`,
    '<ds:SignedInfo>',
    `<ds:CanonicalizationMethod Algorithm="${C14N}"/>`,
    `<ds:SignatureMethod Algorithm="${RSA_SHA1}"/>`,
    '<ds:Reference Id="Reference-comprobante" URI="#comprobante">',
    `<ds:Transforms><ds:Transform Algorithm="${ENVELOPED}"/></ds:Transforms>`,
    `<ds:DigestMethod Algorithm="${SHA1}"/>`,
    '<ds:DigestValue></ds:DigestValue>',
    '</ds:Reference>',
    '<ds:Reference Id="Reference-SignedProperties" URI="#SignedProperties-veltro">',
    `<ds:Transforms><ds:Transform Algorithm="${C14N}"/></ds:Transforms>`,
    `<ds:DigestMethod Algorithm="${SHA1}"/>`,
    '<ds:DigestValue></ds:DigestValue>',
    '</ds:Reference>',
    '</ds:SignedInfo>',
    '<ds:SignatureValue></ds:SignatureValue>',
    '<ds:KeyInfo Id="Certificate-veltro">',
    '<ds:X509Data>',
    `<ds:X509Certificate>${material.certificateBase64}</ds:X509Certificate>`,
    '</ds:X509Data>',
    '</ds:KeyInfo>',
    '<ds:Object Id="SignatureObject-veltro">',
    `<xades:QualifyingProperties xmlns:xades="${XADES_NS}" Target="#Signature-veltro">`,
    '<xades:SignedProperties Id="SignedProperties-veltro">',
    '<xades:SignedSignatureProperties>',
    `<xades:SigningTime>${signingTime}</xades:SigningTime>`,
    '<xades:SigningCertificate>',
    '<xades:Cert>',
    '<xades:CertDigest>',
    `<ds:DigestMethod Algorithm="${SHA1}"/>`,
    `<ds:DigestValue>${material.certificateDigestBase64}</ds:DigestValue>`,
    '</xades:CertDigest>',
    '<xades:IssuerSerial>',
    `<ds:X509IssuerName>${material.issuerName}</ds:X509IssuerName>`,
    `<ds:X509SerialNumber>${material.serialNumber}</ds:X509SerialNumber>`,
    '</xades:IssuerSerial>',
    '</xades:Cert>',
    '</xades:SigningCertificate>',
    '</xades:SignedSignatureProperties>',
    '</xades:SignedProperties>',
    '</xades:QualifyingProperties>',
    '</ds:Object>',
    '</ds:Signature>',
  ].join('');

  const signatureDoc = parser.parseFromString(signatureXml, 'text/xml');
  const signature = document.importNode
    ? document.importNode(signatureDoc.documentElement, true)
    : signatureDoc.documentElement;
  root.appendChild(signature);

  // 3. Digest de SignedProperties ya insertado en el documento final.
  const signedProperties = findFirst(signature, 'SignedProperties');
  const signedPropertiesDigest = sha1Base64(canonicalizer.process(signedProperties, {}));

  // 4. Volcar los digests en las referencias (los dos primeros DigestValue
  //    del documento pertenecen a SignedInfo).
  const digestValues = allElements(signature, 'DigestValue');
  digestValues[0].textContent = documentDigest;
  digestValues[1].textContent = signedPropertiesDigest;

  // 5. Firmar SignedInfo canonizado.
  const signedInfo = findFirst(signature, 'SignedInfo');
  const signedInfoCanonical = canonicalizer.process(signedInfo, {});
  const signatureValue = signSha1Rsa(signedInfoCanonical, material.privateKeyPem);
  findFirst(signature, 'SignatureValue').textContent = signatureValue;

  const serialized = new XMLSerializer().serializeToString(root);
  return `<?xml version="1.0" encoding="UTF-8"?>${serialized}`;
}
