import { createHash } from 'node:crypto';
import { DOMParser } from '@xmldom/xmldom';
import { C14nCanonicalization } from 'xml-crypto';
import forge from 'node-forge';
import { signInvoiceXml, type SigningMaterial } from './xml-signer';

const INVOICE =
  '<?xml version="1.0" encoding="UTF-8"?>' +
  '<factura id="comprobante" version="2.1.0" xmlns:ds="http://www.w3.org/2000/09/xmldsig#">' +
  '<infoTributaria><ruc>1790012345001</ruc><razonSocial>VELTRO &amp; CIA</razonSocial></infoTributaria>' +
  '<infoFactura><importeTotal>6.34</importeTotal></infoFactura>' +
  '<detalles><detalle><descripcion>Café &amp; té</descripcion></detalle></detalles>' +
  '</factura>';

function buildMaterial(): { material: SigningMaterial; publicKey: forge.pki.rsa.PublicKey } {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = keys.publicKey;
  certificate.serialNumber = '01';
  certificate.validity.notBefore = new Date();
  certificate.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attributes = [
    { name: 'commonName', value: 'Firmante de Prueba' },
    { name: 'organizationName', value: 'VELTRO POS' },
    { shortName: 'C', value: 'EC' },
  ];
  certificate.setSubject(attributes as never);
  certificate.setIssuer(attributes as never);
  certificate.sign(keys.privateKey, forge.md.sha256.create());

  const der = Buffer.from(
    forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes(),
    'binary',
  );

  return {
    material: {
      privateKeyPem: forge.pki.privateKeyToPem(keys.privateKey),
      certificateBase64: der.toString('base64'),
      certificateDigestBase64: createHash('sha1').update(der).digest('base64'),
      issuerName: 'CN=Firmante de Prueba,O=VELTRO POS,C=EC',
      serialNumber: '1',
    },
    publicKey: keys.publicKey,
  };
}

function sha1(value: string): string {
  return createHash('sha1').update(value, 'utf8').digest('base64');
}

function allElements(node: any, localName: string, out: any[] = []): any[] {
  if (!node) return out;
  if (node.localName === localName) out.push(node);
  for (let i = 0; i < (node.childNodes?.length ?? 0); i += 1) {
    allElements(node.childNodes[i], localName, out);
  }
  return out;
}

describe('signInvoiceXml', () => {
  const { material, publicKey } = buildMaterial();
  const canonicalizer = new C14nCanonicalization();

  it('produce una firma XAdES-BES verificable', () => {
    const signed = signInvoiceXml(INVOICE, material);
    const document = new DOMParser().parseFromString(signed, 'text/xml');
    const root = document.documentElement as any;
    const signature = allElements(document, 'Signature')[0];
    expect(signature).toBeTruthy();

    // 1. La firma RSA-SHA1 sobre SignedInfo es válida.
    const signedInfo = allElements(signature, 'SignedInfo')[0];
    const signatureValue = allElements(signature, 'SignatureValue')[0].textContent;
    const messageDigest = forge.md.sha1.create();
    messageDigest.update(canonicalizer.process(signedInfo, {}), 'utf8');
    expect(
      publicKey.verify(messageDigest.digest().bytes(), forge.util.decode64(signatureValue)),
    ).toBe(true);

    // 2. El digest del comprobante coincide con el documento sin la firma.
    const withoutSignature = root.cloneNode(true);
    const importedSignature = allElements(withoutSignature, 'Signature')[0];
    withoutSignature.removeChild(importedSignature);
    const digestValues = allElements(signature, 'DigestValue');
    expect(digestValues[0].textContent).toBe(sha1(canonicalizer.process(withoutSignature, {})));

    // 3. El digest de SignedProperties coincide.
    const signedProperties = allElements(signature, 'SignedProperties')[0];
    expect(digestValues[1].textContent).toBe(sha1(canonicalizer.process(signedProperties, {})));

    // 4. El certificado va en KeyInfo y los datos XAdES están presentes.
    expect(allElements(signature, 'X509Certificate')[0].textContent).toBe(
      material.certificateBase64,
    );
    expect(allElements(signature, 'SigningTime').length).toBe(1);
  });

  it('conserva el contenido original y agrega una sola firma', () => {
    const signed = signInvoiceXml(INVOICE, material);
    expect(signed).toContain('VELTRO &amp; CIA');
    expect(signed.match(/<ds:Signature[ >]/g)).toHaveLength(1);
    expect(signed.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });
});
