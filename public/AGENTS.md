# Onchain Model Registry

[Carter Robertson](https://x.com/InCartersEyes) maintains this public list of
neural networks that run inside Ethereum or in a browser using only code
and data from Ethereum mainnet. Weights can be stored directly or derived
deterministically from onchain data by onchain code. Training is optional.

## Explore a model

Open [HELLO WORLD COMPUTER](https://listofaimodelsthatarefullyonchain.com/#hello-world-computer)
and try the example phrase. The model returns a yes or no answer and a
confidence score. No wallet, signature, or payment is required.

Inputs go to public Ethereum servers. Keep personal information out of prompts.

## Read and cite the data

- Browse the [model files](https://github.com/incarterseyes/listofaimodelsthatarefullyonchain/tree/main/models).
  Each JSON file includes the author, contract address, and a sample read-only call.
- See the [example JSON](https://raw.githubusercontent.com/incarterseyes/listofaimodelsthatarefullyonchain/main/models/hello-world-computer.json).
  Use `address` as the target and `call.calldata` as the data for `eth_call`.
- Credit the model's author and link to the entry using
  `https://listofaimodelsthatarefullyonchain.com/#<slug>`.

The registry checks that at least two Ethereum servers agree on the contract
code and result at the same block. Confirming how a model works also requires
reviewing its source.

To suggest a model or correction, read the [contribution guide](https://github.com/incarterseyes/listofaimodelsthatarefullyonchain/blob/main/CONTRIBUTING.md).

## Support the registry

If you found the registry useful, consider supporting Carter Robertson with
an optional donation of ETH or USDC on Ethereum mainnet.

`0x5A084AAEf5eDDD9195F28F6fe056785e01F210eB`
